import runpy, os, json, datetime as dt
from pathlib import Path
s=runpy.run_path('platform-server.py'); s['init'](); provision=s['provision']; uid=s['uid']; log=s['log']; db=s['db']; folder=s['DB'].parent; path=folder/'pilot-invitations.json'
if path.exists(): raise SystemExit('Existing invitation file detected; setup stopped to avoid duplicates.')
clubs=[('Oakfield GAA Demo','GAA','U12 Green',['7-10','11-13','11-13']),('Harbour Soccer Demo','Soccer','U15 Blue',['11-13','14-17','14-17']),('Summit Basketball Demo','Basketball','Development Squad',['14-17','18+','18+'])]
setup={'notice':'Fictional test accounts only. Activate with one-time invitation within 48 hours; keep this file private.','clubs':{},'medical':{}}
with db() as c:
    if c.execute('SELECT 1 FROM users LIMIT 1').fetchone(): raise SystemExit('Database already has accounts. Setup stopped to avoid overwriting them.')
    for name,sport,team,bands in clubs:
        club,tid=uid(),uid(); admin=provision(c,None,None,'club'); coach=provision(c,None,None,'coach'); c.execute('INSERT INTO clubs VALUES(?,?)',(club,name)); c.execute('INSERT INTO teams VALUES(?,?,?,?)',(tid,club,team,sport)); c.execute('INSERT INTO club_staff VALUES(?,?)',(admin['user_id'],club)); c.execute('INSERT INTO coach_teams VALUES(?,?)',(coach['user_id'],tid)); log(c,None,'pilot_club_created',club); log(c,None,'team_created',tid)
        accounts={'team':team,'sport':sport,'club_admin':admin,'coach':coach,'players':[]}
        for band in bands:
            player=provision(c,None,None,'player',age_band=band,actor=coach['user_id']); c.execute('INSERT INTO roster VALUES(?,?)',(player['player_id'],tid)); entry={'age_band':band,'player':player}
            if band!='18+':
                guardian=provision(c,None,None,'guardian',actor=coach['user_id']); c.execute('INSERT INTO guardians VALUES(?,?)',(guardian['user_id'],player['player_id'])); entry['guardian']=guardian
            accounts['players'].append(entry)
        start=dt.datetime.now(dt.timezone.utc)+dt.timedelta(days=2); c.execute('INSERT INTO fixtures VALUES(?,?,?,?,?,NULL)',(uid(),tid,'Team training',start.isoformat(),60)); c.execute('INSERT INTO play_sessions VALUES(?,?,?,?,?,?,?,0)',(uid(),tid,'Skills session','Demo club facilities',(start+dt.timedelta(days=1)).isoformat(),60,12)); setup['clubs'][name]=accounts
    for p in s['PRO_FIELDS']: setup['medical'][p]=provision(c,None,None,'medical',p)
    # Restrict the private invitation file before writing; keep outside the repository.
    fd=os.open(path,os.O_WRONLY|os.O_CREAT|os.O_EXCL,0o600)
    with os.fdopen(fd,'w') as f: json.dump(setup,f,indent=2)
    counts={t:c.execute('SELECT COUNT(*) FROM '+t).fetchone()[0] for t in ['clubs','teams','users','players','guardians','fixtures','play_sessions']}
    print('Pilot created:',counts); print('Private invitation file:',path)
