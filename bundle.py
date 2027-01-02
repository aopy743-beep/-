# يعمل أثناء البناء: يضع المكتبات داخل التطبيق، ويلوّن شاشة البداية بالبرتقالي
import os, re, glob, urllib.request
from urllib.parse import urljoin

APP = "android/app/src/main/assets/public"
RES = "android/app/src/main/res"
ORANGE = "#FF7A1A"

def read(p):
    with open(p, encoding="utf-8", newline="") as f: return f.read()

def write(p, s):
    with open(p, "w", encoding="utf-8", newline="") as f: f.write(s)

def download(url, path):
    req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0"})
    for attempt in range(3):
        try:
            data = urllib.request.urlopen(req, timeout=60).read()
            if data: break
        except Exception:
            if attempt == 2: raise
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with open(path, "wb") as f: f.write(data)
    return data

# 1) المكتبات
done = {}
def local(url):
    if "rtl-text" in url: return url  # يُحمَّل داخل عامل الخريطة ويحتاج رابطاً كاملاً
    if url not in done:
        name = re.sub(r"[^A-Za-z0-9._-]", "_", url.split("://", 1)[1].split("?")[0])
        data = download(url, os.path.join(APP, "vendor", name))
        if name.endswith(".css"):  # صور وخطوط يطلبها ملف التنسيق
            for ref in set(re.findall(rb"url\(\s*['\"]?([^'\")]+)", data)):
                ref = ref.decode()
                if ref.startswith(("data:", "#", "http")): continue
                download(urljoin(url, ref), os.path.normpath(os.path.join(APP, "vendor", ref.split("?")[0].split("#")[0])))
        done[url] = "vendor/" + name
    return done[url]

LIB = re.compile(r"""(["'])(https://[^"'\s<>]+\.(?:js|css)(?:\?[^"'\s<>]*)?)\1""")
for page in glob.glob(APP + "/*.html") + glob.glob(APP + "/*.js"):
    text = read(page)
    new = LIB.sub(lambda m: m.group(1) + local(m.group(2)) + m.group(1), text)
    if new != text: write(page, new)
print("bundled:", len(done))
assert done, "no libraries found"

# 2) شاشة بداية أندرويد
for png in glob.glob(RES + "/drawable*/splash.png"): os.remove(png)
os.makedirs(RES + "/drawable", exist_ok=True)
write(RES + "/drawable/splash.xml", '<shape xmlns:android="http://schemas.android.com/apk/res/android"><solid android:color="%s"/></shape>' % ORANGE)
write(RES + "/values/saree_colors.xml", '<resources><color name="saree_splash">%s</color></resources>' % ORANGE)
styles = read(RES + "/values/styles.xml")
styles, n = re.subn(r'(<style name="AppTheme\.NoActionBarLaunch"[^>]*>)', r'\1<item name="windowSplashScreenBackground">@color/saree_splash</item>', styles)
assert n == 1, "launch theme not found"
write(RES + "/values/styles.xml", styles)

# 3) تطبيق الزبون: غطاء برتقالي حتى تجهز الصفحة الرئيسية الجديدة
index = APP + "/index.html"
html = read(index)
if "saree-home.js" in html:
    cover = ('<div id="sboot" style="position:fixed;inset:0;z-index:2147483647;background:%s;display:flex;align-items:center;justify-content:center">'
             '<img src="saree-icon-512.png" alt="" style="width:190px;height:190px;border-radius:50%%"></div>'
             '<script>(function(){var t=Date.now(),i=setInterval(function(){if(document.querySelector("#patchTaxiBtn>span[data-sv]")||Date.now()-t>6000){'
             'clearInterval(i);var e=document.getElementById("sboot");if(e)e.remove()}},100)})()</script>') % ORANGE
    html, n = re.subn(r"<body[^>]*>", lambda m: m.group(0) + cover, html, count=1)
    assert n == 1
    write(index, html)

# 4) زر رجوع الهاتف: يرجع صفحة صفحة ثم يخرج (يحتاج إضافة @capacitor/app)
back = ('<script>(function(){function app(){return window.Capacitor&&Capacitor.Plugins&&Capacitor.Plugins.App}'
        'window.sareeExit=function(){var a=app();if(a)a.exitApp();else history.back()};'
        'if(app())app().addListener("backButton",function(e){if(e.canGoBack)history.back();else window.sareeExit()})})()</script>')
for path, old, new in ((index, "if(exitArm){history.back();return}", "if(exitArm){sareeExit();return}"),
                       (APP + "/saree-back.js", "{ try { history.back(); } catch (_) {} return; }", "{ sareeExit(); return; }")):
    if os.path.exists(path):
        text = read(path)
        if old in text: write(path, text.replace(old, new))
html, n = re.subn(r"<body[^>]*>", lambda m: m.group(0) + back, read(index), count=1)
assert n == 1
write(index, html)
