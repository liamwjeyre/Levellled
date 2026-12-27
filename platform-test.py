"""Integration tests: real HTTP requests, temporary fictional DB, no production data."""
import importlib.util, tempfile, pathlib, unittest, datetime as dt, json
from fastapi.testclient import TestClient
spec=importlib.util.spec_from_file_location("platform_server",pathlib.Path(__file__).with_name("platform-server.py"))
s=importlib.util.module_from_spec(spec);spec.loader.exec_module(s)
DESKTOP="Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/130.0.0.0 Safari/537.36"
MOBILE="Mozilla/5.0 (iPhone; CPU iPhone OS 18_0) AppleWebKit/605.1.15 Mobile/15E148 Safari/604.1"
PASSWORD="Fictional-test-password-2026!"
class AccessTests(unittest.TestCase):
    def setUp(self):
        self.temp=tempfile.TemporaryDirectory(dir=pathlib.Path(__file__).parent);s.DB=pathlib.Path(self.temp.name)/"test.sqlite3";s.init()
        y=dt.date.today().year
        self.ids={}
        with s.db() as c:
            for role,key,band,pro in [("player","child","11-13",None),("player","other","11-13",None),("player","adult","18+",None),("guardian","guardian",None,None),("guardian","otherguardian",None,None),("coach","coach",None,None),("coach","othercoach",None,None),("club","club",None,None),("medical","physio",None,"physio"),("medical","massage",None,"massage")]:
                self.ids[key]=s.provision(c,key+"@test.invalid",key,role,pro,band)
            self.p=self.ids["child"]["player_id"];self.other=self.ids["other"]["player_id"];self.adult=self.ids["adult"]["player_id"]
            self.club=s.uid();self.team=s.uid();self.team2=s.uid();self.club2=s.uid();self.fixture=s.uid()
            for id,name in [(self.club,"Test club"),(self.club2,"Other club")]: c.execute("INSERT INTO clubs VALUES(?,?)",(id,name))
            for id,club in [(self.team,self.club),(self.team2,self.club2)]: c.execute("INSERT INTO teams VALUES(?,?,?,?)",(id,club,id,"Soccer"))
            for key,tid in [("coach",self.team),("othercoach",self.team2)]: c.execute("INSERT INTO coach_teams VALUES(?,?)",(self.ids[key]["user_id"],tid))
            c.execute("INSERT INTO club_staff VALUES(?,?)",(self.ids["club"]["user_id"],self.club))
            for key,pid in [("guardian",self.p),("otherguardian",self.other),("guardian",self.adult)]:c.execute("INSERT INTO guardians VALUES(?,?)",(self.ids[key]["user_id"],pid))
            for pid,tid in [(self.p,self.team),(self.other,self.team2)]:c.execute("INSERT INTO roster VALUES(?,?)",(pid,tid))
            c.execute("INSERT INTO fixtures VALUES(?,?,?,?,?,NULL)",(self.fixture,self.team,"Training",s.stamp(),60))
            c.execute("INSERT INTO clinical VALUES(?,?,?,?,?)",(s.uid(),self.p,"rehab",s.stamp(),"Fictional rehab record"))
            c.execute("INSERT INTO clinical VALUES(?,?,?,?,?)",(s.uid(),self.p,"medical_summary",s.stamp(),"DOCTOR ONLY EXAMPLE"))
        self.clients={}
    def tearDown(self):
        for c in self.clients.values():c.close()
        self.temp.cleanup()
    def client(self,key):
        if key in self.clients:return self.clients[key]
        i=self.ids[key];c=TestClient(s.app,headers={"Origin":s.ORIGIN,"User-Agent":DESKTOP,"X-Levelled-Device":"desktop"})
        code=s.token_at(i["mfa_secret"],s.now()//30-1) if i["mfa_secret"] else ""
        r=c.post("/api/activate",json={"token":i["invitation"],"password":PASSWORD,"otp":code});self.assertEqual(r.status_code,200,r.text)
        code=s.token_at(i["mfa_secret"],s.now()//30) if i["mfa_secret"] else ""
        r=c.post("/api/login",json={"email":i["login"],"password":PASSWORD,"otp":code});self.assertEqual(r.status_code,200,r.text)
        c.headers["X-CSRF-Token"]=r.json()["csrf"];self.clients[key]=c;return c
    def path(self,p):return "/api/players/"+p
    def grant(self,client,p,pro="physio",fields=None,days=3):
        return client.post("/api/grants",json={"player_id":p,"professional_email":pro+"@test.invalid","fields":fields or ["symptoms","rehab"],"days":days})
    def test_authentication_and_static_shell(self):
        c=TestClient(s.app,headers={"Origin":s.ORIGIN})
        self.assertEqual(c.get("/api/workspace").status_code,401)
        self.assertEqual(c.get("/").status_code,200);self.assertEqual(c.get("/assets/platform.js").status_code,200)
        self.assertEqual(c.get("/assets/platform-server.py").status_code,404)
        self.assertEqual(c.get("/").headers["cache-control"],"no-store")
        p=self.client("child")
        self.assertIn("HttpOnly",p.cookies.jar._cookies["testserver.local"]["/"]["levelled_session"]._rest)
        self.assertEqual(p.post("/api/logout",json={},headers={"Origin":"https://other.invalid"}).status_code,403)
        self.assertEqual(p.post("/api/logout",json={},headers={"X-CSRF-Token":"wrong"}).status_code,403)
        self.assertEqual(p.post("/api/logout",json={}).status_code,200);self.assertEqual(p.get("/api/workspace").status_code,401)
    def test_player_and_guardian_isolation_and_age(self):
        child=self.client("child");g=self.client("guardian")
        self.assertEqual(child.get(self.path(self.p)).status_code,200)
        for pid in (self.other,self.adult):self.assertEqual(child.get(self.path(pid)).status_code,403)
        self.assertEqual(g.get(self.path(self.p)).status_code,200)
        for pid in (self.other,self.adult): self.assertEqual(g.get(self.path(pid)).status_code,403)
        self.assertFalse(child.get(self.path(self.p)).json()["can_consent"])
        self.assertTrue(g.get(self.path(self.p)).json()["can_consent"])
        self.assertEqual([x["id"] for x in g.get("/api/workspace").json()["players"]],[self.p])
    def test_coach_and_club_team_boundaries(self):
        coach=self.client("coach");club=self.client("club");other=self.client("othercoach")
        w=coach.get("/api/workspace").json();self.assertEqual([t["id"] for t in w["teams"]],[self.team])
        self.assertEqual([p["id"] for p in w["teams"][0]["players"]],[self.p])
        self.assertEqual(coach.get(self.path(self.p)).status_code,403)
        self.assertEqual(other.post("/api/minutes",json={"fixture_id":self.fixture,"player_id":self.p,"minutes":10}).status_code,403)
        self.assertEqual(coach.post("/api/minutes",json={"fixture_id":self.fixture,"player_id":self.other,"minutes":10}).status_code,403)
        self.assertEqual(coach.post("/api/minutes",json={"fixture_id":self.fixture,"player_id":self.p,"minutes":70}).status_code,422)
        self.assertEqual(coach.post("/api/minutes",json={"fixture_id":self.fixture,"player_id":self.p,"minutes":22}).status_code,200)
        cw=club.get("/api/workspace").json();self.assertEqual(cw["teams"][0]["minutes_total"],22);self.assertNotIn("players",cw["teams"][0]);self.assertEqual(len(cw["teams"]),1)
        self.assertEqual(club.get(self.path(self.p)).status_code,403)
        self.assertEqual(club.post("/api/fixtures",json={"team_id":self.team2,"title":"Wrong club","starts":"2026-01-01T10:00","duration":30}).status_code,403)
    def test_welfare_privacy_and_medical_consent(self):
        child=self.client("child");g=self.client("guardian");coach=self.client("coach");med=self.client("physio")
        a={"zones":{"Knees":{"type":"Sore / heavy","level":"Mild","worse":"No"}},"energy":3,"sleep":4,"fun":3,"stress":3,"confidence":3,"activity":["Rest day"],"route":"coach-too","noteTags":["Busy school week"]}
        self.assertEqual(child.post(self.path(self.other)+"/checkins",json={"track":"quick","answers":a}).status_code,403)
        self.assertEqual(g.post(self.path(self.p)+"/checkins",json={"track":"quick","answers":a}).status_code,403)
        self.assertEqual(child.post(self.path(self.p)+"/checkins",json={"track":"quick","answers":{**a,"notes":"PRIVATE QA TEXT"}}).status_code,422)
        self.assertEqual(child.post(self.path(self.p)+"/checkins",json={"track":"quick","answers":a}).status_code,200)
        coach_data=coach.get("/api/workspace").json();self.assertIn("Check-in shared",json.dumps(coach_data));self.assertNotIn("Busy school week",json.dumps(coach_data));self.assertNotIn("Knees",json.dumps(coach_data))
        self.assertEqual(med.get(self.path(self.p)).status_code,403)
        self.assertEqual(self.grant(child,self.p).status_code,403)
        self.assertEqual(self.grant(g,self.other).status_code,403)
        self.assertEqual(self.grant(g,self.adult).status_code,403)
        self.assertEqual(self.grant(g,self.p,fields=["medical_summary"]).status_code,422)
        r=self.grant(g,self.p);self.assertEqual(r.status_code,200,r.text);gid=r.json()["id"]
        result=med.get(self.path(self.p));self.assertEqual(result.status_code,200,result.text)
        data=result.json()["medical"];self.assertIn("symptoms",data);self.assertIn("rehab",data);self.assertNotIn("medical_summary",data);self.assertNotIn("Busy school week",result.text)
        self.assertEqual(med.get(self.path(self.p),headers={"User-Agent":MOBILE}).status_code,403)
        self.assertEqual(med.get("/api/workspace",headers={"Sec-CH-UA-Mobile":"?1"}).status_code,403)
        self.assertEqual(med.get("/api/workspace",headers={"X-Levelled-Device":"mobile"}).status_code,403)
        self.assertEqual(med.get(self.path(self.other)).status_code,403)
        self.assertEqual(g.post("/api/grants/"+gid+"/revoke",json={}).status_code,200)
        self.assertEqual(med.get(self.path(self.p)).status_code,403)
        r=self.grant(g,self.p);self.assertEqual(r.status_code,200)
        with s.db() as c:c.execute("UPDATE grants SET expires=? WHERE id=?",(s.now()-1,r.json()["id"]))
        self.assertEqual(med.get(self.path(self.p)).status_code,403)
        with s.db() as c:self.assertTrue(s.one(c,"SELECT 1 FROM audit WHERE event='medical_read'"))
    def test_adult_consent_and_guardian_removal(self):
        a=self.client("adult");g=self.client("guardian");med=self.client("physio")
        self.assertEqual(self.grant(a,self.adult).status_code,200);self.assertEqual(med.get(self.path(self.adult)).status_code,200)
        self.assertEqual(self.grant(g,self.p).status_code,200);self.assertEqual(med.get(self.path(self.p)).status_code,200)
        with s.db() as c:c.execute("DELETE FROM guardians WHERE player_id=?",(self.p,))
        self.assertEqual(g.get(self.path(self.p)).status_code,403);self.assertEqual(med.get(self.path(self.p)).status_code,403)
    def test_medical_mfa_and_mobile_signin(self):
        i=self.ids["physio"];c=TestClient(s.app,headers={"Origin":s.ORIGIN,"User-Agent":DESKTOP,"X-Levelled-Device":"desktop"})
        code=s.token_at(i["mfa_secret"],s.now()//30-1)
        self.assertEqual(c.post("/api/activate",json={"token":i["invitation"],"password":PASSWORD,"otp":""}).status_code,403)
        self.assertEqual(c.post("/api/activate",json={"token":i["invitation"],"password":PASSWORD,"otp":code},headers={"User-Agent":MOBILE}).status_code,403)
        self.assertEqual(c.post("/api/activate",json={"token":i["invitation"],"password":PASSWORD,"otp":code}).status_code,200)
        creds={"email":"physio@test.invalid","password":PASSWORD,"otp":s.token_at(i["mfa_secret"],s.now()//30)}
        self.assertEqual(c.post("/api/login",json=creds,headers={"User-Agent":MOBILE}).status_code,401)
        self.assertEqual(c.post("/api/login",json={**creds,"otp":""}).status_code,401)
        self.assertEqual(c.post("/api/login",json=creds).status_code,200)
        self.assertEqual(c.post("/api/login",json=creds).status_code,401)
    def test_revocation_on_age_transition(self):
        g=self.client("guardian");med=self.client("physio")
        self.assertEqual(self.grant(g,self.p).status_code,200);self.assertEqual(med.get(self.path(self.p)).status_code,200)
        with s.db() as c:c.execute("UPDATE players SET age_band=? WHERE id=?",("18+",self.p))
        self.assertEqual(med.get(self.path(self.p)).status_code,403);self.assertEqual(g.get(self.path(self.p)).status_code,403)
    def activate_new(self,key,account):
        self.ids[key]=account
        return self.client(key)
    def test_club_setup_and_numbered_player_lifecycle(self):
        club=self.client("club"); denied=self.client("othercoach")
        self.assertEqual(club.post("/api/pilot/teams",json={"club_id":self.club2,"name":"Other team","sport":"GAA"}).status_code,403)
        self.assertEqual(denied.post("/api/pilot/teams",json={"club_id":self.club,"name":"Other team","sport":"GAA"}).status_code,403)
        r=club.post("/api/pilot/teams",json={"club_id":self.club,"name":"U12 GAA","sport":"GAA"})
        self.assertEqual(r.status_code,200,r.text);tid=r.json()["id"]
        r=club.post("/api/pilot/coaches",json={"team_id":tid})
        self.assertEqual(r.status_code,200,r.text);newcoach=r.json()
        self.assertEqual(club.post("/api/pilot/coaches",json={"team_id":self.team2}).status_code,403)
        coach=self.activate_new("newcoach",newcoach)
        self.assertEqual(coach.get("/api/workspace").json()["teams"][0]["id"],tid)
        self.assertEqual(coach.post("/api/pilot/players",json={"team_id":self.team2,"age_band":"11-13"}).status_code,403)
        self.assertEqual(coach.post("/api/pilot/players",json={"team_id":tid,"age_band":"11-13","name":"Real Name","dob":"2014-01-02","email":"a@b.invalid"}).status_code,422)
        r=coach.post("/api/pilot/players",json={"team_id":tid,"age_band":"11-13"})
        self.assertEqual(r.status_code,200,r.text);acct=r.json();pid=acct["player_id"]
        self.assertRegex(acct["number"],r"^[0-9]{8}$")
        with s.db() as c:
            p=s.one(c,"SELECT * FROM players WHERE id=?",(pid,))
            self.assertNotIn("dob",p.keys())
            u=s.one(c,"SELECT * FROM users WHERE id=?",(acct["user_id"],))
            self.assertEqual(u["name"],"Player #"+acct["number"]);self.assertEqual(u["email"],"p"+acct["number"])
            self.assertIsNone(s.one(c,"SELECT 1 FROM invites WHERE token=?",(acct["invitation"],)))
        # Lost unused invitation may be reissued; the old token immediately fails.
        q=coach.post("/api/pilot/reissue",json={"team_id":tid,"account_id":acct["user_id"]});self.assertEqual(q.status_code,200)
        guest=TestClient(s.app,headers={"Origin":s.ORIGIN})
        self.assertEqual(guest.post("/api/activate",json={"token":acct["invitation"],"password":PASSWORD}).status_code,400)
        acct["invitation"]=q.json()["invitation"]
        child=self.activate_new("newchild",acct)
        self.assertEqual(child.get(self.path(pid)).json()["number"],acct["number"])
        self.assertEqual(coach.post("/api/pilot/reissue",json={"team_id":tid,"account_id":acct["user_id"]}).status_code,422)
        self.assertEqual(coach.post("/api/pilot/guardians",json={"team_id":tid,"player_id":pid,"relationship_confirmed":False}).status_code,422)
        r=coach.post("/api/pilot/guardians",json={"team_id":tid,"player_id":pid,"relationship_confirmed":True})
        self.assertEqual(r.status_code,200,r.text);guard=self.activate_new("newguardian",r.json())
        self.assertEqual(guard.get(self.path(pid)).status_code,200)
        self.assertEqual(guard.get(self.path(self.p)).status_code,403)
        self.assertEqual(club.get(self.path(pid)).status_code,403)
        # Shared fixture/result/minutes appear for own player and guardian, club aggregates only.
        r=coach.post("/api/fixtures",json={"team_id":tid,"title":"Test fixture","starts":"2026-12-29T18:00","duration":60})
        self.assertEqual(r.status_code,200);fid=r.json()["id"]
        self.assertEqual(coach.post("/api/pilot/results",json={"fixture_id":fid,"home_score":4,"away_score":2}).status_code,200)
        self.assertEqual(coach.post("/api/minutes",json={"fixture_id":fid,"player_id":pid,"minutes":35}).status_code,200)
        f=guard.get(self.path(pid)).json()["fixtures"][0];self.assertEqual(f["minutes"],35);self.assertEqual(f["result"],"4 – 2")
        team=next(t for t in club.get("/api/workspace").json()["teams"] if t["id"]==tid)
        self.assertEqual(team["minutes_total"],35);self.assertNotIn("players",team)
    def test_cross_team_enrollment_requires_consent_and_one_time_code(self):
        coach=self.client("coach");other=self.client("othercoach");g=self.client("guardian");child=self.client("child")
        self.assertEqual(child.post("/api/pilot/enrollment-code",json={"player_id":self.p}).status_code,403)
        r=g.post("/api/pilot/enrollment-code",json={"player_id":self.p});self.assertEqual(r.status_code,200)
        token=r.json()["invitation"]
        self.assertEqual(other.post("/api/pilot/enrollments",json={"team_id":self.team,"token":token}).status_code,403)
        self.assertEqual(other.post("/api/pilot/enrollments",json={"team_id":self.team2,"token":token}).status_code,200)
        self.assertEqual(other.post("/api/pilot/enrollments",json={"team_id":self.team2,"token":token}).status_code,422)
        self.assertEqual(len([p for p in other.get("/api/workspace").json()["teams"][0]["players"] if p["id"]==self.p]),1)
        self.assertEqual(other.post("/api/pilot/remove-roster",json={"team_id":self.team2,"player_id":self.p}).status_code,200)
        self.assertNotIn(self.p,[p["id"] for p in other.get("/api/workspace").json()["teams"][0]["players"]])
        self.assertIn(self.p,[p["id"] for p in coach.get("/api/workspace").json()["teams"][0]["players"]])
    def test_existing_guardian_requires_acceptance(self):
        coach=self.client("coach");g=self.client("guardian");otherg=self.client("otherguardian")
        r=coach.post("/api/pilot/players",json={"team_id":self.team,"age_band":"7-10"});self.assertEqual(r.status_code,200);p=r.json()["player_id"]
        r=coach.post("/api/pilot/guardian-links",json={"team_id":self.team,"player_id":p,"guardian_code":self.ids["guardian"]["login"],"relationship_confirmed":True})
        self.assertEqual(r.status_code,200);token=r.json()["invitation"]
        self.assertEqual(g.get(self.path(p)).status_code,403)
        self.assertEqual(otherg.post("/api/pilot/accept-guardian-link",json={"token":token}).status_code,422)
        self.assertEqual(g.post("/api/pilot/accept-guardian-link",json={"token":token}).status_code,200)
        self.assertEqual(g.get(self.path(p)).status_code,200)
        self.assertEqual(g.post("/api/pilot/accept-guardian-link",json={"token":token}).status_code,422)
    def test_welfare_all_tracks_structured_only(self):
        coach=self.client("coach")
        for band,track,a in [
            ("7-10","buddy",{"noPain":True,"zones":{},"battery":"Full","sleep":"Great","fun":"Good","activity":["Club / Team"],"duration":"Medium","route":"parent-only"}),
            ("11-13","quick",{"noPain":True,"zones":{},"energy":4,"sleep":4,"fun":3,"stress":4,"confidence":3,"activity":["Club training"],"minutes":40,"effort":"Medium","route":"parent-physio"}),
            ("18+","athlete",{"noPain":True,"zones":{},"energy":7,"sleep":6,"mood":6,"motivation":8,"confidence":7,"hours":"7–8","rest":False,"sessionRows":[{"sport":"GAA","duration":60,"effort":5,"confirmed":True,"title":"Do not persist this title"}],"coach":True,"parentPhysio":True})
        ]:
            r=coach.post("/api/pilot/players",json={"team_id":self.team,"age_band":band});self.assertEqual(r.status_code,200);acct=r.json()
            p=self.activate_new(track,acct);path=self.path(acct["player_id"])
            self.assertEqual(p.post(path+"/checkins",json={"track":track,"answers":{**a,"notes":"Free text forbidden"}}).status_code,422)
            self.assertEqual(p.post(path+"/checkins",json={"track":track,"answers":a}).status_code,200)
            result=p.get(path).json();self.assertEqual(result["track"],track);self.assertNotIn("Do not persist",json.dumps(result))
            if band=="18+":self.assertEqual(coach.post("/api/pilot/guardians",json={"team_id":self.team,"player_id":acct["player_id"],"relationship_confirmed":True}).status_code,422)
    def test_play_booking_capacity_and_visibility(self):
        club=self.client("club");coach=self.client("coach");g=self.client("guardian");child=self.client("child");other=self.client("othercoach")
        future=(dt.datetime.now(dt.timezone.utc)+dt.timedelta(days=3)).isoformat()
        payload={"team_id":self.team,"kind":"Social game","venue":"Fictional club grounds","starts":future,"duration":60,"capacity":2}
        self.assertEqual(other.post("/api/play/sessions",json=payload).status_code,403)
        r=club.post("/api/play/sessions",json=payload);self.assertEqual(r.status_code,200,r.text);sid=r.json()["id"]
        self.assertEqual(g.post("/api/play/book",json={"session_id":sid,"player_id":self.other}).status_code,403)
        self.assertEqual(child.post("/api/play/book",json={"session_id":sid,"player_id":self.p}).status_code,200)
        self.assertEqual(g.post("/api/play/book",json={"session_id":sid,"player_id":self.p}).status_code,200)
        self.assertEqual(child.get(self.path(self.p)).json()["play"][0]["booked"],1)
        pids=[]
        for key in ["second","third"]:
            r=coach.post("/api/pilot/players",json={"team_id":self.team,"age_band":"18+"})
            self.assertEqual(r.status_code,200);acct=r.json();c=self.activate_new(key,acct);pids.append((c,acct["player_id"]))
        c,pid=pids[0];self.assertEqual(c.post("/api/play/book",json={"session_id":sid,"player_id":pid}).status_code,200)
        c3,pid3=pids[1];self.assertEqual(c3.post("/api/play/book",json={"session_id":sid,"player_id":pid3}).status_code,409)
        cp=coach.get("/api/workspace").json()["teams"][0]["play"][0];self.assertEqual(len(cp["players"]),2)
        cl=club.get("/api/workspace").json()["teams"][0]["play"][0];self.assertEqual(cl["booked"],2);self.assertNotIn("players",cl)
        self.assertEqual(child.post("/api/play/leave",json={"session_id":sid,"player_id":self.p}).status_code,200)
        self.assertEqual(c3.post("/api/play/book",json={"session_id":sid,"player_id":pid3}).status_code,200)
        self.assertEqual(other.post("/api/play/cancel",json={"session_id":sid}).status_code,403)
        self.assertEqual(coach.post("/api/play/cancel",json={"session_id":sid}).status_code,200)
        self.assertEqual(child.post("/api/play/book",json={"session_id":sid,"player_id":self.p}).status_code,422)
if __name__=="__main__":unittest.main(verbosity=2)
