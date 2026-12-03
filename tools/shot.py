"""Drive the xDylanFPS page in headless Chromium (GPU on, audio muted) and save screenshots.
usage: python -s tools/shot.py <out-folder> <scenario> [width height]
scenarios: gate | page | phone | models | fx | func | code | menu | audio
Needs: pip install playwright, then python -m playwright install chromium. Not needed to run the page.
"""
import json
import sys
import time
from pathlib import Path

from playwright.sync_api import sync_playwright

URL = (Path(__file__).resolve().parent.parent / "index.html").as_uri()
out = Path(sys.argv[1]); out.mkdir(parents=True, exist_ok=True)
scenario = sys.argv[2]
W = int(sys.argv[3]) if len(sys.argv) > 3 else 1920
H = int(sys.argv[4]) if len(sys.argv) > 4 else 1080
logs = []


def note(*a):
    print(*a, flush=True)


with sync_playwright() as p:
    b = p.chromium.launch(headless=True, args=["--use-angle=d3d11", "--ignore-gpu-blocklist", "--enable-gpu", "--mute-audio", "--autoplay-policy=no-user-gesture-required"])
    ctx = b.new_context(viewport={"width": W, "height": H}, device_scale_factor=1 if W > 600 else 2, has_touch=W <= 600, is_mobile=W <= 600)
    page = ctx.new_page()
    page.on("console", lambda m: logs.append(f"[{m.type}] {m.text}"))
    page.on("pageerror", lambda e: logs.append(f"[pageerror] {e}"))

    def ready(url):
        page.goto(url)
        page.wait_for_function("window.XD && XD.app && XD.app.state.ready", timeout=60000)

    def shot(name, **kw):
        page.screenshot(path=str(out / f"{name}.png"), **kw)
        note("saved", name)

    def overflow():
        return page.evaluate("document.documentElement.scrollWidth - document.documentElement.clientWidth")

    if scenario == "gate":
        t0 = time.time(); ready(URL + "?q=1"); note("boot seconds", round(time.time() - t0, 2))
        note("renderer", page.evaluate("(() => { const g = document.createElement('canvas').getContext('webgl2'); const e = g.getExtension('WEBGL_debug_renderer_info'); return e ? g.getParameter(e.UNMASKED_RENDERER_WEBGL) : 'n/a'; })()"))
        page.wait_for_timeout(600); shot("gate-1-ready")
        page.mouse.move(W * 0.3, H * 0.35); page.wait_for_timeout(500); shot("gate-2-lamp")
        page.click("#enterQuiet")
        for i, ms in enumerate([450, 500, 350, 350, 400, 900]):
            page.wait_for_timeout(ms); shot(f"gate-{3 + i}-open")
        note("fps", page.evaluate("XD.app.state.fps"), "q", page.evaluate("XD.app.state.q"))
    elif scenario == "page":
        ready(URL + "?nogate=1&q=1"); page.wait_for_timeout(1500)
        shot("p-hero")
        ids = ["models", "build", "work", "vfx", "scripts", "process", "contact"]
        for i in ids:
            page.evaluate("id => document.getElementById(id).scrollIntoView({behavior:'instant', block:'start'})", i)
            page.wait_for_timeout(1300); shot(f"p-{i}")
            if i == "work":
                page.mouse.wheel(0, 700); page.wait_for_timeout(1200); shot("p-work-2")
        page.evaluate("window.scrollTo(0, document.documentElement.scrollHeight)"); page.wait_for_timeout(900); shot("p-foot")
        note("overflow px", overflow())
        note("fps", page.evaluate("XD.app.state.fps"))
    elif scenario == "phone":
        ready(URL + "?q=1"); page.wait_for_timeout(600); shot("m-gate")
        note("gate overflow", overflow())
        page.click("#enterQuiet"); page.wait_for_timeout(3600); shot("m-hero")
        for i in ["models", "build", "work", "vfx", "scripts", "process", "contact"]:
            page.evaluate("id => document.getElementById(id).scrollIntoView({behavior:'instant', block:'start'})", i)
            page.wait_for_timeout(1200); shot(f"m-{i}")
        note("overflow px", overflow())
        wide = page.evaluate("""() => [...document.querySelectorAll('body *')].filter(e => { const r = e.getBoundingClientRect(); return r.width > 0 && r.right > innerWidth + 1 && getComputedStyle(e).position !== 'fixed'; }).slice(0, 12).map(e => e.tagName + '.' + e.className + '#' + e.id + ' right=' + Math.round(e.getBoundingClientRect().right))""")
        note("past the right edge:", json.dumps(wide, indent=1))
    elif scenario == "models":
        ready(URL + "?nogate=1&q=1"); page.wait_for_timeout(800)
        page.evaluate("document.getElementById('showStage').scrollIntoView({behavior:'instant', block:'center'})"); page.wait_for_timeout(900)
        view = page.locator("#showStage .show-view")
        for i, name in enumerate(["drone", "sidearm", "crate", "cell", "grenade"]):
            page.evaluate("i => { XD.app.showSet(i, true); }", i); page.wait_for_timeout(1500)
            view.screenshot(path=str(out / f"model-{name}.png")); note("saved", name)
        for mode in ["clay", "wire"]:
            page.click(f".modes .tab[data-mode={mode}]"); page.wait_for_timeout(700)
            view.screenshot(path=str(out / f"model-grenade-{mode}.png"))
        page.evaluate("XD.app.showSet(1, true)"); page.wait_for_timeout(900); view.screenshot(path=str(out / "model-sidearm-wire.png"))
        note("fps", page.evaluate("XD.app.state.fps"))
    elif scenario == "fx":
        ready(URL + "?nogate=1&q=1"); page.wait_for_timeout(800)
        page.evaluate("document.querySelector('.vfx-player').scrollIntoView({behavior:'instant', block:'center'})"); page.wait_for_timeout(900)
        view = page.locator(".vfx-view")
        for name, waits in {"muzzle": [140, 500], "plasma": [900], "shock": [250, 700], "arc": [500], "fire": [1600], "portal": [1500]}.items():
            page.evaluate("id => { XD.app.fxSet(id, true); }", name)
            for k, ms in enumerate(waits):
                page.wait_for_timeout(ms); view.screenshot(path=str(out / f"fx-{name}-{k}.png"))
            note("saved", name)
        note("fps", page.evaluate("XD.app.state.fps"))
    elif scenario == "func":
        ready(URL + "?q=1")
        ok = lambda name, cond: note(("PASS " if cond else "FAIL ") + name)
        ok("gate shows the enter buttons", page.is_visible("#enter") and not page.is_visible("#boot"))
        ok("page behind the gate is inert", page.evaluate("document.querySelector('main').inert"))
        page.click("#enter"); page.wait_for_timeout(3300)   # the with-sound path; this browser is muted
        ok("gate gone after entering", page.evaluate("document.getElementById('gate').classList.contains('gone') && !document.body.classList.contains('gated')"))
        ok("sound engine on, context running", page.evaluate("XD.app.sound.on && XD.app.sound.ctx.state") == "running")
        ok("sound button pressed", page.get_attribute("#soundBtn", "aria-pressed") == "true")
        page.click("#soundBtn"); ok("sound button toggles off", page.get_attribute("#soundBtn", "aria-pressed") == "false")
        page.click("#nav a[href='#models']"); page.wait_for_timeout(1200)
        page.click("#showNext"); page.wait_for_timeout(300)
        ok("next model", page.inner_text("#showIdx") == "02" and "SIDEARM" in page.inner_text("#showTitle").upper())
        page.click("#showStrip .pick >> nth=3"); ok("strip picks a model", page.inner_text("#showIdx") == "04")
        page.click(".modes .tab[data-mode=wire]"); ok("wireframe mode", page.evaluate("XD.app.state && document.querySelector('.modes .tab[data-mode=wire]').getAttribute('aria-pressed')") == "true")
        box = page.locator("#showGL").bounding_box(); y0 = page.evaluate("0")  # drag turns the model
        page.mouse.move(box["x"] + 200, box["y"] + 200); page.mouse.down(); page.mouse.move(box["x"] + 320, box["y"] + 210, steps=6); page.mouse.up()
        page.wait_for_timeout(200); shot("f-wire-turned")
        page.evaluate("document.getElementById('work').scrollIntoView({behavior:'instant'})"); page.wait_for_timeout(900)
        page.click("#workTabs .tab[data-f=script]"); n = page.evaluate("[...document.querySelectorAll('#works .work')].filter(w => !w.classList.contains('hide')).length")
        ok(f"script filter shows 4 cards (got {n})", n == 4)
        page.click("#workTabs .tab[data-f=all]")
        page.click("#works .work[data-i='6']"); page.wait_for_timeout(1500)
        ok("vfx card opens the Shockwave effect", page.inner_text("#vfxTitle").upper() == "SHOCKWAVE" and page.evaluate("XD.app.fx.id") == "shock")
        page.click("#vfxSwatches .sw >> nth=2"); page.wait_for_timeout(500); shot("f-shock-toxic")
        page.click("#vfxPlay"); ok("pause", page.evaluate("XD.app.fx.playing") is False)
        page.click("#vfxFire"); ok("fire resumes", page.evaluate("XD.app.fx.playing") is True)
        page.evaluate("document.querySelector('.code-win').scrollIntoView({behavior:'instant', block:'center'})"); page.wait_for_timeout(900)
        for i, name in enumerate(["HEALTHCOMPONENT.CPP", "BATCH_EXPORT.PY", "SHOCKWAVE.FRAG"]):
            page.click(f"#codeTabs .tab >> nth={i + 1}"); page.wait_for_timeout(250); shot(f"f-code-{i + 1}", clip=page.locator(".code-win").bounding_box())
        ok("shader tab holds the effect's source", "fx(vec2 p, float t)" in page.inner_text("#code"))
        page.click("#codeCopy"); page.wait_for_timeout(300); ok("copy shows a toast", "COPIED" in page.inner_text("#toast").upper())
        s0 = page.evaluate("XD.app.lab.shots"); box = page.locator("#labCv").bounding_box()
        page.mouse.move(box["x"] + box["width"] / 2, box["y"] + box["height"] / 2); page.mouse.down(); page.wait_for_timeout(1250); page.mouse.up()
        s1 = page.evaluate("XD.app.lab.shots"); ok(f"holding fires about 12 shots (got {s1 - s0})", 10 <= s1 - s0 <= 15)
        shot("f-lab", clip=page.locator(".lab").bounding_box())
        page.click("#labReset"); ok("clear target", page.evaluate("XD.app.lab.holes.length") == 0)
        page.evaluate("document.getElementById('contact').scrollIntoView({behavior:'instant'})"); page.wait_for_timeout(900)
        page.click("#links .lnk >> nth=0"); page.wait_for_timeout(300); ok("empty link says so", "NOT SET" in page.inner_text("#toast").upper())
        note("fps", page.evaluate("XD.app.state.fps"))
    elif scenario == "code":
        ready(URL + "?nogate=1&q=1"); page.wait_for_timeout(600)
        page.evaluate("document.querySelector('.code-win').scrollIntoView({behavior:'instant', block:'start'}); window.scrollBy(0, -90)"); page.wait_for_timeout(900)
        for i in [1, 2, 3]:
            page.click(f"#codeTabs .tab >> nth={i}"); page.wait_for_timeout(300); shot(f"code-{i}")
    elif scenario == "menu":
        ready(URL + "?nogate=1&q=1"); page.wait_for_timeout(800)
        page.click("#menuBtn"); page.wait_for_timeout(500); shot("menu-open")
        page.click("#nav a[href='#vfx']"); page.wait_for_timeout(1500); shot("menu-went")
        note("menu closed:", page.get_attribute("#menuBtn", "aria-expanded"))
    elif scenario == "audio":
        ready(URL + "?nogate=1")
        res = page.evaluate("""async () => {
          const out = {};
          for (const name of ['tick', 'click', 'shot', 'whoosh', 'door', 'hum']) {
            const ctx = new OfflineAudioContext(1, 44100 * 4, 44100), g = ctx.createGain(); g.gain.value = 0.7; g.connect(ctx.destination);
            if (name === 'hum') { const h = XD.SFX.hum(ctx, g); h.gain.value = 0.05; } else XD.SFX[name](ctx, g, 0.05);
            const buf = await ctx.startRendering(), d = buf.getChannelData(0); let peak = 0, sum = 0;
            for (let i = 0; i < d.length; i++) { const a = Math.abs(d[i]); if (a > peak) peak = a; sum += d[i] * d[i]; }
            out[name] = { peak: +peak.toFixed(3), rms: +Math.sqrt(sum / d.length).toFixed(4) };
          }
          return out; }""")
        note(json.dumps(res, indent=1))
    b.close()

note("--- console ---")
for line in logs:
    note(line)
