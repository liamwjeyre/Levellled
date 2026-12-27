"""Levelled local-only authenticated development server. Fictional data only."""
import argparse, base64, datetime as dt, hashlib, hmac, json, os, re, secrets, sqlite3, struct, time
from pathlib import Path
from contextlib import contextmanager
from fastapi import FastAPI, Request, HTTPException
from fastapi.responses import FileResponse, JSONResponse
from pydantic import BaseModel, Field
import uvicorn

ROOT=Path(__file__).resolve().parent
DB=Path(os.environ.get("LEVELLED_DB",str(Path.home()/".levelled-dev"/"platform.sqlite3")))
ORIGIN=os.environ.get("LEVELLED_ORIGIN","http://127.0.0.1:8000")
COOKIE="levelled_session"
ROLES={"player","guardian","coach","club","medical"}
PRO_FIELDS={
 "massage": {"participation","restrictions"},
 "physio": {"participation","restrictions","symptoms","function","rehab"},
 "doctor": {"restrictions","symptoms","medical_summary","tests","referral"},
 "msk": {"restrictions","symptoms","function","tests","referral","rehab"}
}
SPORTS={"GAA","Soccer","Basketball"}
SCHEMA="""
CREATE TABLE IF NOT EXISTS users(id TEXT PRIMARY KEY,email TEXT UNIQUE NOT NULL, name TEXT NOT NULL, role TEXT NOT NULL CHECK(role IN('player','guardian','coach','club','medical')), password TEXT, active INTEGER DEFAULT 0, professional TEXT, totp TEXT, last_otp INTEGER DEFAULT -1);
CREATE TABLE IF NOT EXISTS invites(token TEXT PRIMARY KEY,user_id TEXT NOT NULL REFERENCES users(id), expires INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS sessions(token TEXT PRIMARY KEY,user_id TEXT NOT NULL REFERENCES users(id), expires INTEGER NOT NULL, csrf TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS players(id TEXT PRIMARY KEY,user_id TEXT UNIQUE NOT NULL REFERENCES users(id),dob TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS guardians(user_id TEXT REFERENCES users(id), player_id TEXT REFERENCES players(id), PRIMARY KEY(user_id,player_id));
CREATE TABLE IF NOT EXISTS clubs(id TEXT PRIMARY KEY,name TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS club_staff(user_id TEXT REFERENCES users(id),club_id TEXT REFERENCES clubs(id),PRIMARY KEY(user_id,club_id));
CREATE TABLE IF NOT EXISTS teams(id TEXT PRIMARY KEY,club_id TEXT REFERENCES clubs(id),name TEXT NOT NULL,sport TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS coach_teams(user_id TEXT REFERENCES users(id),team_id TEXT REFERENCES teams(id),PRIMARY KEY(user_id,team_id));
CREATE TABLE IF NOT EXISTS roster(player_id TEXT REFERENCES players(id),team_id TEXT REFERENCES teams(id),PRIMARY KEY(player_id,team_id));
CREATE TABLE IF NOT EXISTS fixtures(id TEXT PRIMARY KEY,team_id TEXT REFERENCES teams(id),title TEXT NOT NULL,starts TEXT NOT NULL,duration INTEGER NOT NULL,result TEXT);
CREATE TABLE IF NOT EXISTS minutes(fixture_id TEXT REFERENCES fixtures(id),player_id TEXT REFERENCES players(id),minutes INTEGER NOT NULL,PRIMARY KEY(fixture_id,player_id));
CREATE TABLE IF NOT EXISTS checks(id TEXT PRIMARY KEY,player_id TEXT REFERENCES players(id),at TEXT NOT NULL,track TEXT NOT NULL,answers TEXT NOT NULL,coach_share INTEGER NOT NULL,guardian_pain INTEGER NOT NULL,medical_share INTEGER NOT NULL,status TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS clinical(id TEXT PRIMARY KEY,player_id TEXT REFERENCES players(id),category TEXT NOT NULL,at TEXT NOT NULL,value TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS grants(id TEXT PRIMARY KEY,player_id TEXT REFERENCES players(id),grantee TEXT REFERENCES users(id),grantor TEXT REFERENCES users(id),fields TEXT NOT NULL,expires INTEGER NOT NULL,created INTEGER NOT NULL,revoked INTEGER);
CREATE TABLE IF NOT EXISTS audit(id INTEGER PRIMARY KEY AUTOINCREMENT,at TEXT NOT NULL,actor TEXT,event TEXT NOT NULL,subject TEXT,detail TEXT);
CREATE TABLE IF NOT EXISTS attempts(key TEXT PRIMARY KEY, count INTEGER NOT NULL, until INTEGER NOT NULL);
"""
def now(): return int(time.time())
def stamp(): return dt.datetime.now(dt.timezone.utc).isoformat()
def uid(): return secrets.token_hex(16)
def digest(s): return hashlib.sha256(s.encode()).hexdigest()
def fail(status,detail): raise HTTPException(status,detail)
@contextmanager
def db():
    DB.parent.mkdir(parents=True,exist_ok=True)
    conn=sqlite3.connect(DB,timeout=10)
    conn.row_factory=sqlite3.Row
    conn.execute("PRAGMA foreign_keys=ON")
    try:
        yield conn
        conn.commit()
    except Exception:
        conn.rollback(); raise
    finally: conn.close()
def init():
    with db() as c: c.executescript(SCHEMA)
    if os.name!="nt": os.chmod(DB,0o600)
def one(c,sql,args=()): return c.execute(sql,args).fetchone()
def rows(c,sql,args=()): return [dict(r) for r in c.execute(sql,args)]
def log(c,actor,event,subject=None,detail=None):
    c.execute("INSERT INTO audit(at,actor,event,subject,detail) VALUES(?,?,?,?,?)",(stamp(),actor,event,subject,detail))
def password_hash(password):
    salt=secrets.token_bytes(16)
    return salt.hex()+":"+hashlib.scrypt(password.encode(),salt=salt,n=2**14,r=8,p=1).hex()
def password_ok(password,encoded):
    try:
        salt,h=encoded.split(":")
        return hmac.compare_digest(bytes.fromhex(h),hashlib.scrypt(password.encode(),salt=bytes.fromhex(salt),n=2**14,r=8,p=1))
    except (ValueError,AttributeError): return False
def token_at(secret,counter):
    msg=struct.pack(">Q",counter)
    mac=hmac.new(base64.b32decode(secret),msg,hashlib.sha1).digest()
    n=mac[-1]&15
    return str((struct.unpack(">I",mac[n:n+4])[0]&0x7fffffff)%1000000).zfill(6)
def otp_ok(c,u,code):
    if not u["totp"] or not re.fullmatch(r"\d{6}",code or ""): return False
    for counter in range(now()//30-1,now()//30+2):
        if counter>u["last_otp"] and hmac.compare_digest(token_at(u["totp"],counter),code):
            c.execute("UPDATE users SET last_otp=? WHERE id=?",(counter,u["id"])); return True
    return False
def is_desktop(req):
    # OS / browser hints are spoofable; conservative policy, not hardware attestation.
    ua=req.headers.get("user-agent","").lower()
    mobile=req.headers.get("sec-ch-ua-mobile","").strip()
    if req.headers.get("x-levelled-device")!="desktop": return False
    if mobile=="?1" or any(x in ua for x in ("mobile","android","iphone","ipad","ipod","tablet","silk","kindle")): return False
    return any(x in ua for x in ("windows nt","macintosh","x11","cros")) and any(x in ua for x in ("chrome/","firefox/","safari/","edg/"))
def age(dob):
    b=dt.date.fromisoformat(dob); t=dt.date.today()
    return t.year-b.year-((t.month,t.day)<(b.month,b.day))
def player(c,pid):
    p=one(c,"SELECT p.*,u.name FROM players p JOIN users u ON u.id=p.user_id WHERE p.id=?",(pid,))
    if not p: fail(404,"Player not found")
    return p
def guardian_link(c,u,p): return age(p["dob"])<18 and bool(one(c,"SELECT 1 FROM guardians WHERE user_id=? AND player_id=?",(u["id"],p["id"])))
def self_player(u,p): return u["role"]=="player" and u["id"]==p["user_id"]
def family(c,u,p): return self_player(u,p) or (u["role"]=="guardian" and guardian_link(c,u,p))
def consent_owner(c,u,p): return (age(p["dob"])>=18 and self_player(u,p)) or (age(p["dob"])<18 and u["role"]=="guardian" and guardian_link(c,u,p))
def grant_valid(c,g,p):
    if g["revoked"] is not None or g["expires"]<=now(): return False
    grantor=one(c,"SELECT * FROM users WHERE id=? AND active=1",(g["grantor"],))
    return bool(grantor and consent_owner(c,grantor,p))
def coach_team(c,u,tid): return u["role"]=="coach" and bool(one(c,"SELECT 1 FROM coach_teams WHERE user_id=? AND team_id=?",(u["id"],tid)))
def club_team(c,u,tid): return u["role"]=="club" and bool(one(c,"SELECT 1 FROM club_staff s JOIN teams t ON t.club_id=s.club_id WHERE s.user_id=? AND t.id=?",(u["id"],tid)))
def auth(c,req,write=False):
    raw=req.cookies.get(COOKIE,"")
    s=one(c,"SELECT u.*,s.csrf,s.expires FROM sessions s JOIN users u ON u.id=s.user_id WHERE s.token=? AND s.expires>? AND u.active=1",(digest(raw),now()))
    if not s: fail(401,"Sign in to continue")
    if s["role"]=="medical" and not is_desktop(req): fail(403,"Medical access requires a desktop browser")
    if write and not hmac.compare_digest(req.headers.get("x-csrf-token",""),s["csrf"]): fail(403,"Invalid session request")
    return s
def session(c,u):
    token=secrets.token_urlsafe(32); csrf=secrets.token_urlsafe(24)
    ttl=1800 if u["role"]=="medical" else 3600*8
    c.execute("DELETE FROM sessions WHERE expires<=?",(now(),))
    c.execute("INSERT INTO sessions VALUES(?,?,?,?)",(digest(token),u["id"],now()+ttl,csrf))
    return token,csrf,ttl
def attempt(c,key,limit=6):
    r=one(c,"SELECT * FROM attempts WHERE key=?",(key,))
    if r and r["until"]>now() and r["count"]>=limit: return False
    if not r or r["until"]<=now(): c.execute("INSERT OR REPLACE INTO attempts VALUES(?,?,?)",(key,1,now()+900))
    else: c.execute("UPDATE attempts SET count=count+1 WHERE key=?",(key,))
    return True
class Credentials(BaseModel):
    email:str=Field(max_length=254)
    password:str=Field(max_length=256)
    otp:str=Field(default="",max_length=16)
class Activation(BaseModel):
    token:str=Field(min_length=20,max_length=128)
    password:str=Field(min_length=12,max_length=256)
    otp:str=Field(default="",max_length=16)
class GrantInput(BaseModel):
    player_id:str; professional_email:str=Field(max_length=254)
    fields:list[str]=Field(min_length=1,max_length=8)
    days:int=Field(ge=1,le=90)
class FixtureInput(BaseModel):
    team_id:str; title:str=Field(min_length=1,max_length=120); starts:str=Field(max_length=40); duration:int=Field(ge=1,le=240)
class MinutesInput(BaseModel):
    fixture_id:str; player_id:str; minutes:int=Field(ge=0,le=240)
class CheckInput(BaseModel):
    track:str; answers:dict
app=FastAPI(title="Levelled local development",docs_url=None,redoc_url=None,openapi_url=None)
@app.middleware("http")
async def safety(req:Request,call_next):
    if req.method not in ("GET","HEAD","OPTIONS"):
        if req.headers.get("origin")!=ORIGIN: return JSONResponse({"detail":"Same-origin request required"},status_code=403)
        if not req.headers.get("content-type","").startswith("application/json"): return JSONResponse({"detail":"JSON required"},status_code=415)
        if int(req.headers.get("content-length","0") or "0")>65536: return JSONResponse({"detail":"Request too large"},status_code=413)
    res=await call_next(req)
    res.headers["Cache-Control"]="no-store"
    res.headers["X-Content-Type-Options"]="nosniff"
    res.headers["X-Frame-Options"]="DENY"
    res.headers["Referrer-Policy"]="no-referrer"
    res.headers["Content-Security-Policy"]="default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self'; object-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'"
    return res
@app.get("/")
def home(): return FileResponse(ROOT/"platform.html")
@app.get("/assets/{filename}")
def assets(filename:str):
    if filename not in {"platform.js","platform-welfare.js","styles.css","platform.css","levelled-logo.jpg","platform.webmanifest"}: fail(404,"Not found")
    return FileResponse(ROOT/filename)
@app.post("/api/activate")
def activate(data:Activation,req:Request):
    with db() as c:
        inv=one(c,"SELECT i.*,u.role,u.active,u.totp,u.last_otp,u.id FROM invites i JOIN users u ON u.id=i.user_id WHERE token=? AND expires>?",(digest(data.token),now()))
        if not inv or inv["active"]: fail(400,"Invalid or expired invitation")
        if not attempt(c,"activate:"+digest(data.token)): c.commit(); fail(429,"Too many attempts; try later")
        if inv["role"]=="medical" and (not is_desktop(req) or not otp_ok(c,inv,data.otp)): c.commit(); fail(403,"Use an approved desktop browser and valid MFA code")
        c.execute("UPDATE users SET active=1,password=? WHERE id=?",(password_hash(data.password),inv["user_id"]))
        c.execute("DELETE FROM invites WHERE user_id=?",(inv["user_id"],))
        log(c,inv["user_id"],"activated")
    return {"ok":True}
@app.post("/api/login")
def login(data:Credentials,req:Request):
    email=data.email.strip().lower()
    with db() as c:
        ok=attempt(c,"email:"+digest(email)) and attempt(c,"ip:"+str(req.client.host),30)
        if not ok:
            c.commit(); fail(429,"Too many attempts; try later")
        u=one(c,"SELECT * FROM users WHERE email=? AND active=1",(email,))
        valid=password_ok(data.password,u["password"] if u else "00"*16+":"+"00"*64)
        if not u or not valid or (u["role"]=="medical" and (not is_desktop(req) or not otp_ok(c,u,data.otp))):
            log(c,u["id"] if u else None,"login_denied"); c.commit()
            fail(401,"Sign-in failed. Check credentials, device and MFA.")
        c.execute("DELETE FROM attempts WHERE key=?",("email:"+digest(email),))
        raw,csrf,ttl=session(c,u); log(c,u["id"],"login")
    res=JSONResponse({"ok":True,"csrf":csrf})
    res.set_cookie(COOKIE,raw,httponly=True,secure=ORIGIN.startswith("https://"),samesite="strict",max_age=ttl,path="/")
    return res
@app.post("/api/logout")
def logout(req:Request):
    with db() as c:
        u=auth(c,req,True); c.execute("DELETE FROM sessions WHERE token=?",(digest(req.cookies[COOKIE]),)); log(c,u["id"],"logout")
    res=JSONResponse({"ok":True}); res.delete_cookie(COOKIE,path="/"); return res
def fixtures_for_player(c,pid):
    return rows(c,"SELECT f.id,f.title,f.starts,f.duration,f.result,t.sport,t.name team,m.minutes FROM roster r JOIN teams t ON t.id=r.team_id JOIN fixtures f ON f.team_id=t.id LEFT JOIN minutes m ON m.fixture_id=f.id AND m.player_id=r.player_id WHERE r.player_id=? ORDER BY f.starts",(pid,))
def welfare_for(c,p,u):
    own=self_player(u,p)
    records=rows(c,"SELECT id,at,track,answers,guardian_pain FROM checks WHERE player_id=? ORDER BY at DESC",(p["id"],))
    out=[]
    for r in records:
        a=json.loads(r["answers"])
        if not own:
            # Respect the older-player pain sharing choice. Private support is not routed through this build.
            if not r["guardian_pain"]: a.pop("zones",None); a.pop("noPain",None)
            a.pop("support",None)
            if a.get("route")=="private": a.pop("notes",None);a.pop("noteTags",None)
        out.append({"id":r["id"],"at":r["at"],"track":r["track"],"answers":a})
    return out
def medical_data(c,u,p):
    valid=[g for g in rows(c,"SELECT * FROM grants WHERE player_id=? AND grantee=?",(p["id"],u["id"])) if grant_valid(c,g,p)]
    if not valid: fail(403,"No active consent")
    allowed=set().union(*(set(json.loads(g["fields"])) for g in valid)) & PRO_FIELDS[u["professional"]]
    result={}
    if "participation" in allowed:
        result["participation"]=[{k:v for k,v in f.items() if k in {"starts","sport","duration","minutes"}} for f in fixtures_for_player(c,p["id"])]
    if "symptoms" in allowed:
        result["symptoms"]=[{"at":r["at"],"body_map":json.loads(r["answers"]).get("zones",{})} for r in rows(c,"SELECT at,answers FROM checks WHERE player_id=? AND medical_share=1 ORDER BY at DESC",(p["id"],))]
    for field in allowed:
        entries=rows(c,"SELECT at,value FROM clinical WHERE player_id=? AND category=? ORDER BY at DESC",(p["id"],field))
        if field in result: result[field+"_clinical_records"]=entries
        else: result[field]=entries
    log(c,u["id"],"medical_read",p["id"],",".join(sorted(allowed)))
    return result
@app.get("/api/workspace")
def workspace(req:Request):
    with db() as c:
        u=auth(c,req); role=u["role"]
        out={"account":{"name":u["name"],"role":role,"professional":u["professional"]},"csrf":u["csrf"],"players":[],"teams":[]}
        if role=="player":
            ids=rows(c,"SELECT id FROM players WHERE user_id=?",(u["id"],))
        elif role=="guardian":
            ids=rows(c,"SELECT player_id id FROM guardians WHERE user_id=?",(u["id"],))
        elif role=="medical":
            ids=rows(c,"SELECT DISTINCT player_id id FROM grants WHERE grantee=? AND revoked IS NULL AND expires>?",(u["id"],now()))
        else: ids=[]
        for i in ids:
            p=player(c,i["id"])
            if role in {"guardian","player"} and not family(c,u,p): continue
            if role=="medical":
                if not any(grant_valid(c,g,p) for g in rows(c,"SELECT * FROM grants WHERE player_id=? AND grantee=?",(p["id"],u["id"]))): continue
            data={"id":p["id"],"name":p["name"]}
            if role!="medical": data.update({"age":age(p["dob"]),"can_consent":consent_owner(c,u,p)})
            out["players"].append(data)
        if role in {"coach","club"}:
            join="coach_teams s ON s.team_id=t.id" if role=="coach" else "club_staff s ON s.club_id=t.club_id"
            for t in rows(c,f"SELECT t.*,cl.name club FROM teams t JOIN clubs cl ON cl.id=t.club_id JOIN {join} WHERE s.user_id=?",(u["id"],)):
                t["coaches"]=rows(c,"SELECT u.name FROM coach_teams ct JOIN users u ON u.id=ct.user_id WHERE ct.team_id=?",(t["id"],))
                t["fixtures"]=rows(c,"SELECT id,title,starts,duration,result FROM fixtures WHERE team_id=? ORDER BY starts",(t["id"],))
                t["roster_count"]=one(c,"SELECT COUNT(*) n FROM roster WHERE team_id=?",(t["id"],))["n"]
                if role=="coach":
                    t["players"]=rows(c,"SELECT p.id,u.name FROM roster r JOIN players p ON p.id=r.player_id JOIN users u ON u.id=p.user_id WHERE team_id=?",(t["id"],))
                    for p in t["players"]:
                        latest=one(c,"SELECT coach_share,status FROM checks WHERE player_id=? ORDER BY at DESC LIMIT 1",(p["id"],))
                        p["participation"]=latest["status"] if latest and latest["coach_share"] else "Not shared"
                        p["minutes"]=rows(c,"SELECT m.fixture_id,m.minutes FROM minutes m JOIN fixtures f ON f.id=m.fixture_id WHERE f.team_id=? AND m.player_id=?",(t["id"],p["id"]))
                else:
                    t["minutes_total"]=one(c,"SELECT COALESCE(SUM(m.minutes),0) n FROM minutes m JOIN fixtures f ON f.id=m.fixture_id WHERE team_id=?",(t["id"],))["n"]
                out["teams"].append(t)
        log(c,u["id"],"workspace_read")
        return out
@app.get("/api/players/{pid}")
def detail(pid:str,req:Request):
    with db() as c:
        u=auth(c,req); p=player(c,pid)
        if u["role"]=="medical":
            return {"id":pid,"name":p["name"],"medical":medical_data(c,u,p)}
        if not family(c,u,p): fail(403,"No access to this player")
        out={"id":pid,"name":p["name"],"age":age(p["dob"]),"fixtures":fixtures_for_player(c,pid),"checks":welfare_for(c,p,u),"can_consent":consent_owner(c,u,p)}
        if out["can_consent"]:
            out["grants"]=[{"id":g["id"],"professional":g["name"],"type":g["professional"],"fields":json.loads(g["fields"]),"expires":g["expires"],"active":grant_valid(c,g,p)} for g in rows(c,"SELECT g.*,u.name,u.professional FROM grants g JOIN users u ON u.id=g.grantee WHERE player_id=? ORDER BY created DESC",(pid,))]
        log(c,u["id"],"player_read",pid)
        return out
@app.post("/api/players/{pid}/checkins")
def checkin(pid:str,data:CheckInput,req:Request):
    with db() as c:
        u=auth(c,req,True);p=player(c,pid)
        if not self_player(u,p): fail(403,"Only the player may submit their check-in")
        years=age(p["dob"]); expected="buddy" if years<=10 else "quick" if years<=13 else "athlete"
        if years<7 or data.track!=expected: fail(422,"Track does not match verified age")
        a=data.answers
        # Reject arbitrary payloads, unbounded fields and unsupported keys. Clinical validation remains a launch gate.
        keys={"battery","zones","noPain","activity","life","notes","support","energy","sleep","duration","fun","noteOpen","route","minutes","effort","stress","confidence","noteTags","coach","parentPhysio","sessionRows","hours","motivation","rest","legs","mood","school","physical","sleepQuality","lifeLoad"}
        if set(a)-keys or len(json.dumps(a))>16000 or not isinstance(a.get("zones",{}),dict) or not isinstance(a.get("notes",""),str) or len(a.get("notes",""))>500: fail(422,"Invalid check-in")
        zones=a.get("zones",{})
        if any(k not in {"Head","Shoulders","Arms","Tummy","Back","Hips","Knees","Legs","Feet/Ankles"} or not isinstance(v,dict) or set(v)-{"type","level","worse","severity","trend","side"} for k,v in zones.items()): fail(422,"Invalid body map")
        if a.get("support") is True or a.get("route")=="private":
            fail(422,"Private support routing is not operational in local development")
        for z in zones.values():
            if expected=="buddy" and z.get("type") not in {"Just tired/tight","Sharp or hurts"}: fail(422,"Invalid body-map detail")
            if expected=="quick" and (z.get("type") not in {"Sore / heavy","Sharp / nagging"} or z.get("level") not in {"Mild","Medium","Bad"} or z.get("worse") not in {"Yes","No"}): fail(422,"Invalid body-map detail")
            if expected=="athlete" and (z.get("type") not in {"Soreness","Tightness","Sharp/joint"} or z.get("trend") not in {"Better","Same","Worse"} or type(z.get("severity")) is not int or not 1<=z["severity"]<=10): fail(422,"Invalid body-map detail")
            # Only these known columns are returned to a professional.
            if any(not isinstance(v,(str,int,bool)) for v in z.values()): fail(422,"Invalid body-map value")
        if not zones and a.get("noPain") is not True: fail(422,"Complete the body map")
        if expected=="buddy" and (a.get("battery") not in ["Full","Half","Low"] or a.get("sleep") not in ["Great","Okay","Not great"] or not isinstance(a.get("activity"),list) or not a["activity"] or a.get("fun") not in ["Super fun","Good","Meh","Hard / Worried"]): fail(422,"Complete the Buddy Check")
        if expected=="quick" and any(str(a.get(k)) not in {"1","2","3","4","5"} for k in ("energy","sleep","fun","stress","confidence")): fail(422,"Complete the Quick Pulse")
        if expected=="athlete" and (any(str(a.get(k)) not in set(map(str,range(1,11))) for k in ("sleep","energy","mood","motivation","confidence")) or a.get("hours") not in ["<6","6–7","7–8","8–9","9+"]): fail(422,"Complete the Athlete Pulse")
        # Strip unused keys in body map before clinician projection.
        a["zones"]={key:{k:v for k,v in z.items() if k in ({"type"} if expected=="buddy" else {"type","level","worse"} if expected=="quick" else {"type","severity","trend"})} for key,z in zones.items()}
        coach=a.get("route")=="coach-too" if expected!="athlete" else a.get("coach") is True
        parent=expected!="athlete" or a.get("parentPhysio") is True
        medical=expected=="quick" and a.get("route") in {"parent-physio","coach-too"} or expected=="athlete" and a.get("parentPhysio") is True
        # No automated health or selection judgments. Coach sees only check-in shared.
        ident=uid();at=stamp()
        c.execute("INSERT INTO checks VALUES(?,?,?,?,?,?,?,?,?)",(ident,pid,at,data.track,json.dumps(a),int(coach),int(parent),int(medical),"Check-in shared"))
        log(c,u["id"],"checkin_created",pid)
        return {"id":ident,"at":at}
@app.post("/api/grants")
def grant(data:GrantInput,req:Request):
    with db() as c:
        u=auth(c,req,True);p=player(c,data.player_id)
        if not consent_owner(c,u,p): fail(403,"Only the verified guardian of a minor or adult player may consent")
        med=one(c,"SELECT * FROM users WHERE role='medical' AND active=1 AND email=?",(data.professional_email.strip().lower(),))
        if not med or not set(data.fields)<=PRO_FIELDS.get(med["professional"],set()): fail(422,"Professional unavailable or fields outside their approved role")
        ident=uid()
        c.execute("INSERT INTO grants VALUES(?,?,?,?,?,?,?,NULL)",(ident,p["id"],med["id"],u["id"],json.dumps(sorted(set(data.fields))),now()+data.days*86400,now()))
        log(c,u["id"],"consent_granted",p["id"],ident)
        return {"id":ident}
@app.post("/api/grants/{gid}/revoke")
def revoke(gid:str,req:Request):
    with db() as c:
        u=auth(c,req,True);g=one(c,"SELECT * FROM grants WHERE id=?",(gid,))
        if not g: fail(404,"Grant not found")
        p=player(c,g["player_id"])
        if not consent_owner(c,u,p): fail(403,"No permission to revoke")
        c.execute("UPDATE grants SET revoked=? WHERE id=? AND revoked IS NULL",(now(),gid))
        log(c,u["id"],"consent_revoked",p["id"],gid)
    return {"ok":True}
@app.post("/api/fixtures")
def create_fixture(d:FixtureInput,req:Request):
    with db() as c:
        u=auth(c,req,True)
        if not (coach_team(c,u,d.team_id) or club_team(c,u,d.team_id)): fail(403,"Team access denied")
        try: starts=dt.datetime.fromisoformat(d.starts).isoformat()
        except ValueError: fail(422,"Invalid date")
        ident=uid();c.execute("INSERT INTO fixtures VALUES(?,?,?,?,?,NULL)",(ident,d.team_id,d.title,starts,d.duration))
        log(c,u["id"],"fixture_created",ident)
    return {"id":ident}
@app.post("/api/minutes")
def set_minutes(d:MinutesInput,req:Request):
    with db() as c:
        u=auth(c,req,True);f=one(c,"SELECT * FROM fixtures WHERE id=?",(d.fixture_id,))
        if not f or not coach_team(c,u,f["team_id"]): fail(403,"Team access denied")
        if not one(c,"SELECT 1 FROM roster WHERE player_id=? AND team_id=?",(d.player_id,f["team_id"])): fail(403,"Player not on team")
        if d.minutes>f["duration"]: fail(422,"Minutes exceed fixture duration")
        c.execute("INSERT INTO minutes VALUES(?,?,?) ON CONFLICT(fixture_id,player_id) DO UPDATE SET minutes=excluded.minutes",(d.fixture_id,d.player_id,d.minutes))
        log(c,u["id"],"minutes_recorded",d.player_id,d.fixture_id)
    return {"ok":True}
def provision(c,email,name,role,professional=None,dob=None):
    if role not in ROLES or (role=="medical" and professional not in PRO_FIELDS): raise ValueError("Invalid role/speciality")
    if role=="player" and (not dob or age(dob)<7 or age(dob)>120): raise ValueError("Player birthdate required (age 7+)")
    id=uid();totp=base64.b32encode(secrets.token_bytes(20)).decode() if role=="medical" else None
    c.execute("INSERT INTO users(id,email,name,role,professional,totp) VALUES(?,?,?,?,?,?)",(id,email.strip().lower(),name,role,professional,totp))
    pid=uid() if role=="player" else None
    if pid:c.execute("INSERT INTO players VALUES(?,?,?)",(pid,id,dob))
    token=secrets.token_urlsafe(32);c.execute("INSERT INTO invites VALUES(?,?,?)",(digest(token),id,now()+86400*2))
    log(c,None,"operator_invite_created",id)
    return {"user_id":id,"player_id":pid,"invitation":token,"mfa_secret":totp}
def main():
    parser=argparse.ArgumentParser(description="Levelled local development; fictional records only.")
    sub=parser.add_subparsers(dest="cmd",required=True)
    sub.add_parser("serve");sub.add_parser("seed")
    p=sub.add_parser("invite");p.add_argument("role",choices=sorted(ROLES));p.add_argument("email");p.add_argument("name");p.add_argument("--dob");p.add_argument("--professional",choices=PRO_FIELDS)
    p=sub.add_parser("link");p.add_argument("kind",choices=["guardian","coach","club","roster"]);p.add_argument("left");p.add_argument("right")
    p=sub.add_parser("club");p.add_argument("name")
    p=sub.add_parser("team");p.add_argument("club");p.add_argument("name");p.add_argument("sport",choices=sorted(SPORTS))
    p=sub.add_parser("disable");p.add_argument("user_id")
    p=sub.add_parser("unlink");p.add_argument("kind",choices=["guardian","coach","club","roster"]);p.add_argument("left");p.add_argument("right")
    p=sub.add_parser("audit");p.add_argument("--limit",type=int,default=50)
    args=parser.parse_args();init()
    if args.cmd=="serve":
        if ORIGIN!="http://127.0.0.1:8000": raise SystemExit("Local development only. Production hosting is not enabled.")
        uvicorn.run(app,host="127.0.0.1",port=8000,access_log=False);return
    with db() as c:
        if args.cmd=="seed":
            if one(c,"SELECT 1 FROM users LIMIT 1"): raise ValueError("Seed requires an empty database")
            minor=(dt.date.today().replace(year=dt.date.today().year-12,day=1)).isoformat()
            adult=dt.date.today().replace(year=dt.date.today().year-20,day=1).isoformat()
            items={}
            for role,key,name,pro,dob in [("player","child","Jamie Demo",None,minor),("player","adult","Rowan Demo",None,adult),("guardian","guardian","Guardian Demo",None,None),("coach","coach","Coach Demo",None,None),("club","club","Club Manager Demo",None,None),("medical","physio","Physio Demo","physio",None)]:
                email=key+"@levelled.invalid";items[key]={"email":email,**provision(c,email,name,role,pro,dob)}
            club_id=uid();team_id=uid();c.execute("INSERT INTO clubs VALUES(?,?)",(club_id,"Oakfield Demo Club"));c.execute("INSERT INTO teams VALUES(?,?,?,?)",(team_id,club_id,"Demo Soccer","Soccer"))
            c.execute("INSERT INTO guardians VALUES(?,?)",(items["guardian"]["user_id"],items["child"]["player_id"]))
            c.execute("INSERT INTO coach_teams VALUES(?,?)",(items["coach"]["user_id"],team_id))
            c.execute("INSERT INTO club_staff VALUES(?,?)",(items["club"]["user_id"],club_id))
            c.execute("INSERT INTO roster VALUES(?,?)",(items["child"]["player_id"],team_id))
            c.execute("INSERT INTO fixtures VALUES(?,?,?,?,?,NULL)",(uid(),team_id,"Training session",dt.datetime.now().replace(microsecond=0).isoformat(),60))
            print(json.dumps(items,indent=2))
        elif args.cmd=="disable":
            c.execute("UPDATE users SET active=0 WHERE id=?",(args.user_id,));c.execute("DELETE FROM sessions WHERE user_id=?",(args.user_id,));c.execute("DELETE FROM invites WHERE user_id=?",(args.user_id,));log(c,None,"operator_disabled",args.user_id)
        elif args.cmd=="unlink":
            table,left,right={"guardian":("guardians","user_id","player_id"),"coach":("coach_teams","user_id","team_id"),"club":("club_staff","user_id","club_id"),"roster":("roster","player_id","team_id")}[args.kind]
            c.execute(f"DELETE FROM {table} WHERE {left}=? AND {right}=?",(args.left,args.right));log(c,None,"operator_unlink",args.left,args.kind+":"+args.right)
        elif args.cmd=="invite": print(json.dumps(provision(c,args.email,args.name,args.role,args.professional,args.dob),indent=2))
        elif args.cmd=="club":
            id=uid();c.execute("INSERT INTO clubs VALUES(?,?)",(id,args.name));print(id)
        elif args.cmd=="team":
            id=uid();c.execute("INSERT INTO teams VALUES(?,?,?,?)",(id,args.club,args.name,args.sport));print(id)
        elif args.cmd=="link":
            table={"guardian":"guardians","coach":"coach_teams","club":"club_staff","roster":"roster"}[args.kind]
            if args.kind!="roster":
                u=one(c,"SELECT role FROM users WHERE id=?",(args.left,))
                if not u or u["role"]!=args.kind: raise ValueError("Wrong account role")
            c.execute(f"INSERT INTO {table} VALUES(?,?)",(args.left,args.right));log(c,None,"operator_link",args.left,args.kind+":"+args.right)
        elif args.cmd=="audit": print(json.dumps(rows(c,"SELECT * FROM audit ORDER BY id DESC LIMIT ?",(min(args.limit,500),)),indent=2))
if __name__=="__main__": main()
