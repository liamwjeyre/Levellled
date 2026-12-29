import http.server, pathlib, threading
from playwright.sync_api import sync_playwright,expect
root=pathlib.Path(__file__).parent
class Quiet(http.server.SimpleHTTPRequestHandler):
 def __init__(self,*a,**k):super().__init__(*a,directory=str(root),**k)
 def log_message(self,*a):pass
server=http.server.ThreadingHTTPServer(('127.0.0.1',0),Quiet)
threading.Thread(target=server.serve_forever,daemon=True).start()
url=f'http://127.0.0.1:{server.server_port}/'
with sync_playwright() as pw:
 browser=pw.chromium.launch(executable_path='/usr/bin/chromium',headless=True,args=['--no-sandbox'])
 page=browser.new_page(viewport={'width':1366,'height':900})
 errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
 def nav(name):page.locator('#nav').get_by_role('button',name=name,exact=True).click()
 def select_role(role,name):
  page.get_by_role('button',name='Switch view').click()
  page.locator('[data-demo-role="'+role+'"]').click()
  opt=next(x for x in page.locator('#demo-account option').all_text_contents() if name in x)
  page.locator('#demo-account').select_option(label=opt)
  page.get_by_role('button',name='Open workspace').click()
  expect(page.locator('#role')).to_be_visible()
 def play_account(name):
  opt=next(x for x in page.locator('#account option').all_text_contents() if name in x)
  page.locator('#account').select_option(label=opt)
 def dashboard(page):
  page.get_by_role('button',name='Login',exact=True).click()
  page.get_by_role('button',name='Open dashboard',exact=True).click()
 def assert_heading(name):expect(page.get_by_role('heading',name=name,exact=True)).to_be_visible()
 page.goto(url);assert_heading('Player #10000002')
 nav('Calendar');expect(page.locator('#heading')).to_have_text('Calendar')
 nav('Welfare');expect(page.locator('#heading')).to_have_text('Welfare')
 page.locator('#nav-back').click();expect(page.locator('#heading')).to_have_text('Calendar')
 page.locator('#nav-forward').click();expect(page.locator('#heading')).to_have_text('Welfare')
 page.go_back();expect(page.locator('#heading')).to_have_text('Calendar')
 page.locator('#nav-home').click();expect(page.locator('#heading')).to_have_text('Home')
 page.get_by_role('button',name='Start check-in').click();expect(page.get_by_role('heading',name='The Quick Pulse',exact=False)).to_be_visible();page.keyboard.press('Escape')
 select_role('coach','Harbour');assert_heading('Harbour Soccer Demo · Coach')
 # Create from Workspace.
 nav('Levelled Play');page.get_by_role('button',name='Host a session').first.click()
 page.locator('#session-title').fill('Connected soccer trial')
 page.locator('#venue').fill('Fictional field')
 page.locator('#session-level').select_option(label='Beginner')
 page.locator('#play-starts').fill('2031-02-01T10:00');page.locator('#capacity').fill('10')
 page.get_by_role('button',name='Save',exact=True).click()
 expect(page.get_by_role('heading',name='Connected soccer trial · Soccer')).to_be_visible()
 # Move to public Play; same coach and created game.
 page.get_by_role('link',name='Open Play',exact=False).click()
 expect(page.locator('#account')).to_have_value('coach1');assert_heading('Connected soccer trial')
 play_account('Player #10000002');expect(page.locator('#account')).to_have_value('a10000002')
 session=page.locator('.card').filter(has=page.get_by_role('heading',name='Connected soccer trial',exact=True))
 expect(session.get_by_text('0 / 10 booked')).to_be_visible();session.get_by_role('button',name='Join game').click()
 expect(session.get_by_text('1 / 10 booked')).to_be_visible()
 page.get_by_role('button',name='My games').click();assert_heading('Connected soccer trial')
 page.locator('#play-back').click();expect(page.locator('#sectionTitle')).to_have_text('Find or Host a Session')
 page.locator('#play-forward').click();expect(page.locator('#sectionTitle')).to_have_text('My games')
 # Calendar and guardian view both reflect booking.
 dashboard(page);assert_heading('Player #10000002')
 nav('Calendar');expect(page.get_by_text('Connected soccer trial',exact=True)).to_be_visible();expect(page.get_by_text('60 min booked',exact=True)).to_be_visible()
 select_role('guardian','Player #10000002');nav('Calendar');expect(page.get_by_text('Connected soccer trial',exact=True)).to_be_visible()
 # Coach gets the new booking, club sees aggregate.
 select_role('coach','Harbour');expect(page.get_by_text('Connected soccer trial',exact=True)).to_be_visible();expect(page.get_by_text('1 / 10 booked',exact=False)).to_be_visible()
 select_role('club','Harbour');expect(page.get_by_text('Connected soccer trial',exact=True)).to_be_visible()
 # Create a second session from Play as a club; it is reflected in workspace.
 page.get_by_role('link',name='Open Play',exact=False).click()
 page.get_by_role('button',name='+ Host a game',exact=True).click()
 page.locator('#title').fill('Club browser trial');page.locator('#venue').fill('Fictional sports hall');page.locator('#date').fill('2031-02-02');page.locator('#booked').fill('3')
 page.get_by_role('button',name='Create session',exact=True).click()
 assert_heading('Club browser trial');expect(page.get_by_text('3 / 12 booked')).to_be_visible()
 dashboard(page);expect(page.get_by_text('Club browser trial',exact=True)).to_be_visible()
 # Player/guardian isolation and doctor desktop consent still enforced.
 select_role('player','Player #10000001');nav('Calendar');expect(page.get_by_text('Connected soccer trial',exact=True)).to_have_count(0)
 # Browser-local data persists.
 page.reload();assert_heading('Player #10000001');select_role('coach','Harbour');expect(page.get_by_text('Club browser trial',exact=True)).to_be_visible()
 # Verify an unrelated player can book public game, but no raw guest identities to host.
 page.get_by_role('link',name='Open Play',exact=False).click();play_account('Player #10000001')
 session=page.locator('.card').filter(has=page.get_by_role('heading',name='Club browser trial',exact=True))
 session.get_by_role('button',name='Join game').click();expect(session.get_by_text('4 / 12 booked')).to_be_visible()
 play_account('Harbour Soccer Demo · Coach');session=page.locator('.card').filter(has=page.get_by_role('heading',name='Club browser trial',exact=True))
 expect(session.get_by_text('4 / 12 booked')).to_be_visible();expect(session.get_by_text('Booked roster numbers: 10000001')).to_have_count(0)
 page.on('dialog',lambda d:d.accept());session.get_by_role('button',name='Cancel session').click()
 page.get_by_role('button',name='My games').click();expect(session.get_by_text('Cancelled',exact=True).first).to_be_visible()
 play_account('Player #10000001');dashboard(page);nav('Calendar');expect(page.get_by_text('Club browser trial',exact=True)).to_be_visible();expect(page.get_by_text('Cancelled',exact=True)).to_be_visible()
 # Mobile layout and medical desktop restriction.
 mobile=browser.new_page(viewport={'width':390,'height':844},device_scale_factor=1,is_mobile=True,has_touch=True,user_agent='Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148')
 mobile.on('pageerror',lambda e:errors.append(str(e)));mobile.goto(url);expect(mobile.get_by_role('heading',name='Player #10000002')).to_be_visible()
 assert mobile.evaluate('document.documentElement.scrollWidth <= innerWidth')
 mobile.get_by_role('link',name='Open Play',exact=False).click();expect(mobile.locator('#account')).to_be_visible();assert mobile.evaluate('document.documentElement.scrollWidth <= innerWidth')
 dashboard(mobile);mobile.get_by_role('button',name='Switch view').click();mobile.locator('[data-demo-role="medical"]').click();mobile.get_by_role('button',name='Open workspace').click();expect(mobile.get_by_role('heading',name='Desktop access only')).to_be_visible()
 assert not errors,errors
 print('PASS: shared session creation, booking, capacity, player calendar, guardian, coach and club views; native and explicit browser history, reload, cancellation, privacy and mobile widths.')
 browser.close()
server.shutdown()
