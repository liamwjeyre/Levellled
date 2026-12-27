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
            for role,key,dob,pro in [("player","child",f"{y-12}-01-01",None),("player","other",f"{y-12}-01-01",None),("player","adult",f"{y-20}-01-01",None),("guardian","guardian",None,None),("guardian","otherguardian",None,None),("coach","coach",None,None),("coach","othercoach",None,None),("club","club",None,None),("medical","physio",None,"physio"),("medical","massage",None,"massage")]:
                self.ids[key]=s.provision(c,key+"@test.invalid",key,role,pro,dob)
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
        r=c.post("/api/login",json={"email":key+"@test.invalid","password":PASSWORD,"otp":code});self.assertEqual(r.status_code,200,r.text)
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
        a={"zones":{"Knees":{"type":"Sore / heavy","level":"Mild","worse":"No"}},"energy":3,"sleep":4,"fun":3,"stress":3,"confidence":3,"activity":["Rest day"],"route":"coach-too","notes":"PRIVATE QA TEXT"}
        self.assertEqual(child.post(self.path(self.other)+"/checkins",json={"track":"quick","answers":a}).status_code,403)
        self.assertEqual(g.post(self.path(self.p)+"/checkins",json={"track":"quick","answers":a}).status_code,403)
        self.assertEqual(child.post(self.path(self.p)+"/checkins",json={"track":"quick","answers":a}).status_code,200)
        coach_data=coach.get("/api/workspace").json();self.assertIn("Check-in shared",json.dumps(coach_data));self.assertNotIn("PRIVATE QA TEXT",json.dumps(coach_data));self.assertNotIn("Knees",json.dumps(coach_data))
        self.assertEqual(med.get(self.path(self.p)).status_code,403)
        self.assertEqual(self.grant(child,self.p).status_code,403)
        self.assertEqual(self.grant(g,self.other).status_code,403)
        self.assertEqual(self.grant(g,self.adult).status_code,403)
        self.assertEqual(self.grant(g,self.p,fields=["medical_summary"]).status_code,422)
        r=self.grant(g,self.p);self.assertEqual(r.status_code,200,r.text);gid=r.json()["id"]
        result=med.get(self.path(self.p));self.assertEqual(result.status_code,200,result.text)
        data=result.json()["medical"];self.assertIn("symptoms",data);self.assertIn("rehab",data);self.assertNotIn("medical_summary",data);self.assertNotIn("PRIVATE QA TEXT",result.text)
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
        with s.db() as c:c.execute("UPDATE players SET dob=? WHERE id=?",(f"{dt.date.today().year-18}-01-01",self.p))
        self.assertEqual(med.get(self.path(self.p)).status_code,403);self.assertEqual(g.get(self.path(self.p)).status_code,403)
if __name__=="__main__":unittest.main(verbosity=2)
