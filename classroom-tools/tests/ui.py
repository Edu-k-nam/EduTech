"""Run with Python Playwright and Chromium. Pass a served base URL ending with /."""
import sys
import shutil
from playwright.sync_api import sync_playwright

base = sys.argv[1] if len(sys.argv)>1 else 'http://127.0.0.1:4321/'
with sync_playwright() as p:
    b = p.chromium.launch(executable_path=shutil.which('chromium'))
    page = b.new_page(reduced_motion='reduce')
    page.set_default_timeout(4500)
    errors=[]
    page.on('pageerror',lambda e: errors.append(str(e)))
    def tool(i):
        page.locator('nav button').nth(i-1).click()
        assert '00'+str(i) in page.inner_text('.english')
    def click(id):
        page.click('#'+id)
    def fill(id,value):
        page.fill('#'+id,value)
    page.goto(base+'#001')
    assert page.inner_text('#total')=='12 คน'
    fill('names','ก\nข\nก\nง\nจ')
    click('apply')
    for i in range(5):
        click('go')
        page.wait_for_selector('.chips span:nth-child('+str(i+1)+')')
    assert len(set(page.locator('.chips span').all_text_contents()))==5
    click('go')
    assert not page.locator('.chips span').count()
    print('names OK')
    tool(2)
    fill('min','3')
    fill('max','1')
    click('apply')
    assert page.is_visible('#validation')
    fill('max','6')
    fill('skip','4,5')
    click('apply')
    for i in [1,2]:
        click('go')
        page.wait_for_selector('.chips span:nth-child('+str(i)+')')
    assert set(page.locator('.chips span').all_text_contents())=={'3','6'}
    print('numbers OK')
    tool(3)
    page.select_option('#count','2')
    click('go')
    assert sorted(len(s.splitlines()) for s in page.locator('.tile p').all_inner_texts())==[2,3]
    click('use')
    click('confirm')
    assert page.locator('.tile').count()==2
    add='[data-i="0"][data-x="1"]'
    page.click(add)
    page.click(add)
    page.click('[data-i="0"][data-x="-1"]')
    assert page.inner_text('.tile b')=='1'
    click('present')
    assert not page.is_visible('aside')
    click('exit')
    page.reload()
    page.wait_for_selector('.tile')
    assert page.inner_text('.tile b')=='1'
    click('reset')
    click('confirm')
    assert page.inner_text('.tile b')=='0'
    print('groups, scoreboard, presentation & reload OK')
    tool(4)
    fill('minutes','0')
    fill('seconds','1')
    click('apply')
    click('go')
    page.wait_for_function("document.querySelector('#time').textContent==='00:00'")
    assert 'หมดเวลา' in page.inner_text('#stage')
    click('up')
    click('go')
    page.wait_for_function("document.querySelector('#time').textContent==='00:01'")
    click('go')
    assert page.inner_text('#time')=='00:01'
    click('reset')
    assert page.inner_text('#time')=='00:00'
    print('timer OK')
    click('new')
    fill('entry','ป.1/1')
    click('confirm')
    tool(1)
    assert page.inner_text('#total')=='0 คน'
    page.select_option('#rooms',label='ห้องเรียน 1')
    assert page.inner_text('#total')=='5 คน'
    for w in (360,768,1280):
        page.set_viewport_size({'width':w,'height':760})
        for i in range(1,6):
            tool(i)
            assert page.evaluate("document.documentElement.scrollWidth <= innerWidth"),(w,i)
    print('rooms & layout OK')
    click('wipe')
    click('confirm')
    assert page.locator('#rooms option').count()==1
    page.goto(base+'install.html')
    page.wait_for_selector('#copy:enabled')
    assert 'function page_()' in page.input_value('#script')
    print('installer OK')
    assert not errors,errors
    b.close()
