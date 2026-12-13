# Run with Python 3, Playwright and Chrome. Use isolated contexts and a temporary loopback origin.
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from threading import Thread
from playwright.sync_api import sync_playwright
import json

class Quiet(SimpleHTTPRequestHandler):
    def log_message(self, *args): pass

root = Path(__file__).resolve().parents[2]
srv = ThreadingHTTPServer(('127.0.0.1',0), partial(Quiet,directory=str(root)))
srv.daemon_threads = True
Thread(target=srv.serve_forever, daemon=True).start()
base = f'http://127.0.0.1:{srv.server_port}/'
key='after-school-pogs-v1'
errors=[]
def save(p):
    return p.evaluate('k=>JSON.parse(localStorage.getItem(k))',key)
def ready(p,expr):
    p.wait_for_function("k=>{const s=JSON.parse(localStorage.getItem(k));return s && ("+expr+")}",arg=key)
def watch(p):
    p.on("pageerror",lambda err: errors.append(str(err)))
    p.on("response",lambda r: errors.append(str(r.status)+' '+r.url) if r.status>=400 else None)
    p.set_default_timeout(6500)
def act(p,k):
    p.locator('[data-action="'+k+'"]:visible').first.click()
def use(p,k):
    p.locator('[data-act="'+k+'"]:visible').first.click()
def goto(p,route=''):
    p.goto(base+route)
    p.wait_for_selector('#board' if 'brawl' in route else '#main:not(:has(.splash))')
def shop_flow(p):
    goto(p)
    assert save(p)['coins']==3
    act(p,'odds')
    pool=json.loads((root/'实物圆卡重绘'/'manifest.json').read_text(encoding='utf-8-sig'))['cards']
    assert str(len(pool)) in p.locator('#detail').inner_text()
    act(p,'close-dialog')
    act(p,'page-next')
    p.click('[data-slot="9"]')
    act(p,'page-prev')
    p.click('[data-slot="0"]')
    act(p,'buy')
    ready(p,'s.coins===2 && s.pending.slot===0')
    p.reload()
    act(p,'tear')
    p.click('[data-reveal="1"]')
    ready(p,'s.pending.revealed.length===1')
    p.reload()
    p.wait_for_selector('.revealed')
    act(p,'reveal-all')
    ready(p,'s.pending.revealed.length===5')
    act(p,'collect')
    ready(p,'!s.pending && s.packsOpened===1 && s.coins===2')
    assert sum(save(p)['owned'].values())==8
    p.click('.tabs [data-nav=album]')
    p.select_option('#album-status','owned')
    p.fill('#album-search input','坚果')
    p.press('#album-search input','Enter')
    p.click('[data-detail="table-07"]')
    act(p,'detail-flip')
    assert '看卡面' in p.locator('#detail').inner_text()
    act(p,'close-dialog')
    p.select_option('#album-status','missing')
    p.select_option('#album-filter','勇士')
    print('pack + album OK',flush=True)
def arena(p):
    p.click('.tabs [data-nav=arena]')
    act(p,'practice')
    act(p,'demo')
    p.wait_for_timeout(1250)
    assert not save(p)['practiceReward'] and save(p)['coins']==2
    act(p,'reset-practice')
    act(p,'charge-strike')
    p.wait_for_timeout(900)
    act(p,'charge-strike')
    ready(p,'s.practiceReward && s.coins===3')
    p.wait_for_timeout(1450)
    act(p,'reset-practice')
    act(p,'demo')
    p.wait_for_timeout(1250)
    assert save(p)['coins']==3
    act(p,'arena-menu')
    act(p,'choose')
    for card in ['table-07','table-07','table-02']:
        p.click('[data-wager="'+card+'"]')
    act(p,'start-match')
    ready(p,'s.match.turn===0')
    for i in range(3):
        p.wait_for_selector('[data-action=charge-strike]:enabled')
        act(p,'charge-strike')
        p.wait_for_timeout(900)
        act(p,'charge-strike')
        ready(p,'s.match.turn>='+str(i*2+1))
        if i==0:p.reload()
        ready(p,'s.match.turn>='+str(i*2+2))
    p.wait_for_selector('.result-box')
    s=save(p)
    assert s['coins']==4 and len(s['match']['records'])==6
    assert sum(s['owned'].values())==8+s['won']-s['lost']
    print('arena OK: demo ignored; manual reward once; varied aim flips',s['won'],'of 3',flush=True)
def brawl(p):
    p.click('.brawl-link')
    p.wait_for_selector('#board')
    ready(p,'s.brawl?.game?.round===1')
    coin=save(p)['coins']
    f=save(p)['brawl']['game']
    use(p,'level')
    use(p,'level-rookie')
    assert save(p)['brawl']['game']==f
    use(p,'level')
    use(p,'level-standard')
    ready(p,'s.brawl.game.level==="standard"')
    assert save(p)['brawl']['game']['shop']==f['shop']
    use(p,'level')
    use(p,'level-rookie')
    ready(p,'s.brawl.game.level==="rookie"')
    assert save(p)['brawl']['game']==f
    use(p,'opening')
    ready(p,'s.brawl.game.coins===2')
    use(p,'roll')
    use(p,'confirm-roll')
    ready(p,'s.brawl.game.coins===0')
    assert p.locator('[data-act=undo]:visible').first.is_disabled()
    p.click('[data-cell="1"]')
    use(p,'sell')
    use(p,'undo')
    p.locator('[data-trap]').first.click()
    p.click('[data-lane="1"]')
    use(p,'fight')
    use(p,'finish')
    ready(p,'s.brawl.game.phase==="review"')
    p.reload()
    use(p,'continue')
    ready(p,'s.brawl.game.round===2')
    original=save(p)
    use(p,'mode')
    p.click('[data-buy="0"]')
    assert p.locator('[data-cell="1"] .hp').inner_text()=='27'
    use(p,'undo')
    for t,l in [('p-4',0),('p-6',1)]:
        p.click('[data-trap="'+t+'"]')
        p.click('[data-lane="'+str(l)+'"]')
    use(p,'fight')
    use(p,'play')
    use(p,'next')
    use(p,'finish')
    assert p.locator('[data-cell="3"] .hp').inner_text()=='7'
    assert p.locator('.achieved').count()==2
    use(p,'reset')
    p.click('[data-buy="0"]')
    for t,l in [('p-6',0),('p-4',1)]:
        p.click('[data-trap="'+t+'"]')
        p.click('[data-lane="'+str(l)+'"]')
    use(p,'fight')
    use(p,'finish')
    assert p.locator('.achieved').count()==3
    use(p,'mode')
    assert save(p)==original and save(p)['coins']==coin
    use(p,'catalog')
    assert p.locator('.entry').count()==24
    use(p,'close')
    print('brawl + practice isolation OK',flush=True)
def overflow(p):
    outcomes=[]
    for w,h in [(320,568),(360,800),(390,844),(667,375),(768,1024),(921,700),(1366,768)]:
        p.set_viewport_size({'width':w,'height':h})
        for route in ['','#album','#arena','brawl.html','brawl.html#practice']:
            goto(p,route)
            gaps=p.evaluate('''() => [document.documentElement.scrollWidth-innerWidth,document.documentElement.scrollHeight-innerHeight]''')
            if gaps[0]>1 or gaps[1]>50:outcomes.append([w,route or 'shop',gaps])
    assert not outcomes, outcomes
    print('width overflow >1 or height >50',outcomes,flush=True)
def storage_cases(browser):
    # Synthetic local saves in a separate profile only.
    p=browser.new_page()
    watch(p)
    goto(p)
    s=save(p)
    s['coins']=77
    s['box'].pop()
    p.evaluate('([k,s])=>localStorage.setItem(k,JSON.stringify(s))',[key,s])
    p.reload()
    p.wait_for_selector('.hero')
    assert save(p)['coins']==77 and len(save(p)['box'])==40
    assert p.evaluate('k=>JSON.parse(localStorage.getItem(k)).box.length',key+'-damaged')==39
    print('malformed 39-pack save, coins 77 ->',save(p)['coins'],flush=True)
    s=save(p)
    s['coins']=42
    s['poolVersion']+='|retired-test-id'
    p.evaluate('([k,s])=>localStorage.setItem(k,JSON.stringify(s))',[key,s])
    p.reload()
    p.wait_for_selector('#retry-loading:visible')
    print('unknown pool id blocks load, coins preserved',save(p)['coins'],flush=True)
    assert save(p)['coins']==42
    p.close()
def touch(browser):
    p=browser.new_page(viewport={'width':360,'height':800},is_mobile=True,has_touch=True)
    watch(p)
    goto(p,'brawl.html')
    t=lambda k:p.tap('[data-act="'+k+'"]:visible')
    t('opening')
    p.tap('[data-cell="1"]')
    p.tap('[data-cell="2"]')
    t('tab-trap')
    p.locator('[data-trap]').first.tap()
    p.tap('[data-lane="0"]')
    t('fight')
    t('finish')
    t('continue')
    ready(p,'s.brawl.game.round===2')
    p.reload()
    p.wait_for_selector('#board')
    assert save(p)['brawl']['game']['round']==2
    print('touch OK',flush=True)
    p.close()
def full_game(browser):
    ctx=browser.new_context(viewport={'width':1366,'height':768},reduced_motion='reduce')
    p=ctx.new_page()
    watch(p)
    # Deterministic seed 3 only in this test context.
    p.add_init_script('Math.random=()=>3/4294967296')
    goto(p,'brawl.html')
    ready(p,'s.brawl?.game?.round===1')
    before=save(p)
    sibling=ctx.new_page()
    watch(sibling)
    goto(sibling,'brawl.html')
    p.bring_to_front()
    use(p,'opening')
    sibling.wait_for_selector('[data-act=fight]')
    moves=['3','0','3+','1','+','02+','2+','2','']
    for n,order in enumerate(moves,1):
        for m in order:
            if m=='+':
                if p.locator('.bench .selected').count():p.click('.bench .selected')
                use(p,'fill')
            else:
                p.click('[data-buy="'+m+'"]')
        for i in range(1 if n<3 else 2):
            p.locator('[data-trap]').nth(i).click()
            p.click('[data-lane="'+str(1-i)+'"]')
        use(p,'fight')
        use(p,'finish')
        ready(p,'s.brawl.game.records.length==='+str(n))
        if n==1:
            sibling.wait_for_selector('[data-act=continue]')
            sibling.bring_to_front()
            use(sibling,'continue')
            p.bring_to_front()
            p.wait_for_selector('.edit')
            assert save(p)['brawl']['game']['round']==2
        elif n<9:
            if n==6:p.reload()
            use(p,'continue')
    end=save(p)
    assert end['brawl']['game']['hp']==[7,1]
    assert end['brawl']['wins']==1 and end['coins']==before['coins']+1
    assert end['owned']==before['owned']
    p.reload()
    use(p,'play')
    use(p,'finish')
    assert save(sibling)['coins']==end['coins']
    print('9 rounds OK; dual tab sync, review reload, replay, first win OK',flush=True)
    ctx.close()

def cover_interactions(browser):
    ctx=browser.new_context(viewport={'width':360,'height':800},is_mobile=True,has_touch=True)
    p=ctx.new_page()
    watch(p)
    goto(p,'brawl.html#practice')
    p.tap('[data-act=tab-trap]')
    p.tap('[data-trap="p-6"]')
    p.tap('[data-lane="1"]')
    p.tap('[data-lane="1"]')
    assert p.locator('.lanes .filled').count()==0
    p.tap('[data-act=tab-shop]')
    p.tap('[data-buy="0"]')
    assert p.locator('[data-cell="1"] .hp').inner_text()=='27'
    ctx.close()
    print('touch combine and uncover OK',flush=True)

def controls(browser):
    ctx=browser.new_context(viewport={'width':375,'height':667},reduced_motion='reduce')
    ctx.add_init_script("""window.buttons=Array.from({length:16},()=>({pressed:false,value:0}));
        navigator.getGamepads=()=>[{index:0,connected:true,id:'test',buttons:window.buttons,axes:[0,0]}]""")
    p=ctx.new_page()
    watch(p)
    goto(p,'brawl.html')
    def press(i):
        p.evaluate("""i=>new Promise(resolve=>{
          window.buttons[i].pressed=true;
          requestAnimationFrame(()=>requestAnimationFrame(()=>{
            window.buttons[i].pressed=false;
            requestAnimationFrame(()=>resolve());
          }));
        })""",i)
    p.keyboard.press('ArrowDown')
    assert p.evaluate("document.activeElement.dataset.act")== 'opening'
    press(3)
    ready(p,'s.brawl.game.coins===2')
    press(2)
    ready(p,'s.brawl.game.coins===5')
    press(9)
    p.wait_for_selector('#rules[open]')
    press(1)
    p.wait_for_selector('#rules[open]',state='detached')
    press(3)
    ready(p,'s.brawl.game.coins===2')
    press(3)
    use(p,'finish')
    p.set_viewport_size({'width':667,'height':375})
    use(p,'report')
    assert p.locator('#sheet .report li').count()>0
    press(1)
    assert not p.locator('dialog[open]').count()
    print('keyboard, simulated gamepad and landscape report OK',flush=True)
    ctx.close()

def switched_game(browser):
    ctx=browser.new_context(viewport={'width':1366,'height':768},reduced_motion='reduce')
    p=ctx.new_page()
    watch(p)
    goto(p)
    act(p,'buy')
    ready(p,'s.pending && s.coins===2')
    a=save(p)
    p.click('.brawl-link')
    p.wait_for_selector('#board')
    use(p,'opening')
    ready(p,'s.brawl.game.coins===2')
    assert save(p)['pending']==a['pending']
    goto(p)
    assert p.locator('[data-nav=open], [data-action=tear]').count()
    print('paid pack survives brawl switch OK',flush=True)
    ctx.close()


def test_sync_collection(browser):
    ctx=browser.new_context(reduced_motion='reduce')
    ctx.add_init_script("Math.random=()=>.10")
    shop=ctx.new_page()
    watch(shop)
    goto(shop)
    brawl=ctx.new_page()
    watch(brawl)
    goto(brawl,'brawl.html')
    ready(brawl,'s.brawl?.game?.round===1')
    use(brawl,'catalog')
    entry=brawl.locator('.entry').filter(has_text='菜问').first
    assert '借卡' in entry.inner_text()
    shop.bring_to_front()
    act(shop,'buy')
    act(shop,'tear')
    act(shop,'reveal-all')
    act(shop,'collect')
    ready(shop,'s.owned["p-9"]===1')
    brawl.bring_to_front()
    entry.get_by_text('已收藏',exact=False).wait_for()
    stale='借卡' in entry.inner_text()
    brawl.reload()
    use(brawl,'catalog')
    fresh='已收藏' in entry.inner_text()
    assert not stale and fresh
    print('p-9 collection stale in sibling, fresh after reload',stale,fresh,flush=True)
    ctx.close()

if __name__=='__main__':
    with sync_playwright() as pw:
        b=pw.chromium.launch(channel='chrome')
        ctx=b.new_context(viewport={'width':1366,'height':768},reduced_motion='reduce')
        page=ctx.new_page()
        watch(page)
        shop_flow(page)
        arena(page)
        brawl(page)
        overflow(page)
        touch(b)
        cover_interactions(b)
        controls(b)
        switched_game(b)
        full_game(b)
        test_sync_collection(b)
        print('normal flow errors',errors,flush=True)
        assert not errors, errors
        storage_cases(b)
        b.close()
    srv.shutdown()
