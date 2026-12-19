/* ===== 小莓笔记 · 页面脚本 ===== */

/* ===== 左1 折叠 / 展开 ===== */
const main = document.querySelector('.main');
const toggleBtn = document.getElementById('toggleBtn');

toggleBtn.addEventListener('click', () => {
    const collapsed = main.classList.toggle('collapsed');
    toggleBtn.setAttribute('aria-label', collapsed ? '展开' : '收起');
    toggleBtn.setAttribute('title', collapsed ? '展开' : '收起');
});

/* ===== 主题切换 ===== */
const themeBtn = document.getElementById('themeBtn');
const themePop = document.getElementById('themePop');
const swatches = themePop.querySelectorAll('.swatch');

/* ===================================================================
   主题持久化：读写 usettings/settings.json
   -------------------------------------------------------------------
   · 启动时先请求 ./usettings/settings.json
     有 userBlackColor 且是合法颜色 → 用它；文件不存在 / 没这个键 / 值无效 → 用默认
   · 用户点选主题后 → 把该主题的颜色值写回 usettings/settings.json
     键名 userBlackColor，值形如 "#EE6C8E"
   说明：浏览器出于安全限制不能直接改磁盘文件，写文件走 File System Access API
         （Chrome / Edge，页面需通过 http://localhost 或 https 打开）。
         第一次会让你选一次 usettings 文件夹，之后记住句柄静默写入；
         不支持该能力的浏览器则写进 localStorage，下次打开同样生效。
   =================================================================== */
const THEME_FILE = './usettings/settings.json';   // 相对地址，靠页面自身定位
const THEME_KEY = 'userBlackColor';               // 键名
const THEME_LS_KEY = 'userBlackColor';            // 浏览器本地兜底存储

/* 6 套内置主题的主色，用于把文件里的颜色值反查回主题 */
const THEME_ACCENTS = {
    berry: '#FF2E4D',
    sakura: '#EE6C8E',
    lavender: '#9B7BD4',
    peach: '#F58463',
    matcha: '#6FA887',
    seablue: '#5F9BC4'
};

/* 自定义颜色时需要临时覆盖的变量 */
const CUSTOM_VARS = ['--accent', '--accent-d', '--accent-l', '--accent-rgb',
    '--soft', '--bg', '--tintA', '--tintB', '--line'];

const clamp255 = v => Math.max(0, Math.min(255, Math.round(v)));

/* "#abc" / "abcdef" / "#AABBCC" → {r,g,b}，非法返回 null */
function hexToRgb(color) {
    let h = String(color == null ? '' : color).trim().replace(/^#/, '');
    if (h.length === 3) h = h.split('').map(c => c + c).join('');
    if (!/^[0-9a-fA-F]{6}$/.test(h)) return null;
    return {
        r: parseInt(h.slice(0, 2), 16),
        g: parseInt(h.slice(2, 4), 16),
        b: parseInt(h.slice(4, 6), 16)
    };
}

const rgbToHex = (r, g, b) =>
    '#' + [r, g, b].map(v => clamp255(v).toString(16).padStart(2, '0')).join('').toUpperCase();

/* 统一成 "#RRGGBB" 大写，非法返回 null */
function normalizeHex(color) {
    const rgb = hexToRgb(color);
    return rgb ? rgbToHex(rgb.r, rgb.g, rgb.b) : null;
}

/* 把 hex 往 targetHex 混合，ratio = 0~1 的混合比例 */
function mixHex(color, targetHex, ratio) {
    const a = hexToRgb(color), b = hexToRgb(targetHex);
    if (!a || !b) return color;
    const f = (x, y) => clamp255(x + (y - x) * ratio);
    return rgbToHex(f(a.r, b.r), f(a.g, b.g), f(a.b, b.b));
}

function setActiveSwatch(themeKey) {
    swatches.forEach(btn => btn.classList.toggle('active', btn.dataset.theme === themeKey));
}

/* 清掉自定义颜色写在 <html> 上的内联变量 */
function clearCustomTheme() {
    CUSTOM_VARS.forEach(name => document.documentElement.style.removeProperty(name));
}

/* 回到默认主题（莓果红） */
function resetTheme() {
    clearCustomTheme();
    document.documentElement.dataset.theme = 'berry';
    setActiveSwatch('berry');
}

/* 用颜色值上色：命中 6 套内置主题就用主题，否则按这个颜色现算一套 */
function applyThemeByColor(color) {
    const hex = normalizeHex(color);
    if (!hex) return false;

    const hit = Object.keys(THEME_ACCENTS).find(key => THEME_ACCENTS[key].toUpperCase() === hex);
    clearCustomTheme();

    if (hit) {
        document.documentElement.dataset.theme = hit;
        setActiveSwatch(hit);
        return true;
    }

    /* 文件里是自定义颜色：直接派生一套主题变量，保证界面跟着这个颜色走 */
    const rgb = hexToRgb(hex);
    const style = document.documentElement.style;
    document.documentElement.dataset.theme = 'custom';
    style.setProperty('--accent', hex);
    style.setProperty('--accent-d', mixHex(hex, '#000000', .14));
    style.setProperty('--accent-l', mixHex(hex, '#FFFFFF', .16));
    style.setProperty('--accent-rgb', rgb.r + ', ' + rgb.g + ', ' + rgb.b);
    style.setProperty('--soft', mixHex(hex, '#FFFFFF', .90));
    style.setProperty('--bg', mixHex(hex, '#FFFFFF', .965));
    style.setProperty('--tintA', mixHex(hex, '#FFFFFF', .84));
    style.setProperty('--tintB', mixHex(hex, '#FFF0E2', .82));
    style.setProperty('--line', mixHex(hex, '#FFFFFF', .86));
    setActiveSwatch('');
    return true;
}

/* ---------- 读 ---------- */
function readLocalTheme() {
    try {
        const raw = localStorage.getItem(THEME_LS_KEY);
        if (!raw) return null;
        const obj = JSON.parse(raw);
        if (obj && typeof obj === 'object') return obj;
        return {userBlackColor: raw, savedAt: 0};
    } catch (err) {
        return null;
    }
}

async function loadUserTheme() {
    let fromFile = null;

    try {
        const res = await fetch('./usettings/settings.json', {cache: 'no-store'});
        if (res.ok) {
            const json = await res.json();
            if (json && typeof json[THEME_KEY] === 'string' && json[THEME_KEY].trim() !== '') {
                fromFile = {
                    userBlackColor: json[THEME_KEY].trim(),
                    savedAt: Number(json.savedAt) || 0
                };
                console.info('[主题] 读取到 ' + THEME_FILE + '：' + json[THEME_KEY]);
            } else if (json && THEME_KEY in json) {
                console.info('[主题] ' + THEME_FILE + ' 中的 ' + THEME_KEY + ' 没有有效颜色值，使用默认配色');
            } else {
                console.info('[主题] ' + THEME_FILE + ' 中没有 ' + THEME_KEY + '，使用默认配色');
            }
        } else {
            console.info('[主题] 未找到 ' + THEME_FILE + '（HTTP ' + res.status + '），使用默认配色');
        }
    } catch (err) {
        console.info('[主题] 读取 ' + THEME_FILE + ' 失败（' + err.message + '），使用默认配色');
    }

    const fromLocal = readLocalTheme();

    /* 文件和本地缓存都有记录时取较新的那份：文件写不进去时靠本地兜底 */
    let picked = fromFile;
    if (fromLocal && (!fromFile || (Number(fromLocal.savedAt) || 0) > (fromFile.savedAt || 0))) {
        picked = fromLocal;
    }

    if (picked && picked.userBlackColor) {
        const ok = applyThemeByColor(picked.userBlackColor);
        if (!ok) {
            console.info('[主题] 颜色值「' + picked.userBlackColor + '」不合法，使用默认配色');
            resetTheme();
        }
    } else {
        resetTheme();
    }
}

/* ---------- 写 ---------- */

/* 只把值写进 usettings/settings.json：不下载文件，也不弹保存框 / 选择框。
   能覆盖写就写文件，写不进去就只留浏览器本地缓存，下次打开照样自动恢复 */
async function writeThemeFile(color) {
    const payload = JSON.stringify({userBlackColor: color, savedAt: Date.now()}, null, 2);

    try {
        const res = await fetch('./usettings/settings.json', {
            method: 'PUT',
            headers: {'Content-Type': 'application/json'},
            body: payload
        });
        if (res.ok) {
            console.info('[主题] 已写入 usettings/settings.json：' + color);
            return true;
        }
    } catch (err) {
        /* 静态服务不支持 PUT 时会走到这里 */
    }

    console.info('[主题] 当前环境不能直接写文件，颜色已存入本地缓存');
    return false;
}

/* 选中主题后统一走这里：先记本地，再写入 JSON 文件 */
async function saveUserTheme(color) {
    const hex = normalizeHex(color) || color;
    try {
        localStorage.setItem(THEME_LS_KEY, JSON.stringify({userBlackColor: hex, savedAt: Date.now()}));
    } catch (err) {
        /* 隐私模式等场景忽略 */
    }
    const written = await writeThemeFile(hex);
}

function openPop(open) {
    themePop.hidden = !open;
    themeBtn.classList.toggle('is-open', open);
    themeBtn.setAttribute('aria-expanded', String(open));
}

themeBtn.addEventListener('click', e => {
    e.stopPropagation();
    openPop(themePop.hidden);
});

swatches.forEach(btn => {
    btn.addEventListener('click', async e => {
        e.stopPropagation();
        clearCustomTheme();
        document.documentElement.dataset.theme = btn.dataset.theme;
        setActiveSwatch(btn.dataset.theme);
        openPop(false);
        /* 把选中的颜色值写进 usettings/settings.json */
        await saveUserTheme(THEME_ACCENTS[btn.dataset.theme]);
    });
});

/* 启动：按 usettings/settings.json 里的颜色值初始化主题 */
loadUserTheme();

document.addEventListener('click', e => {
    if (!themePop.hidden && !themePop.contains(e.target) && e.target !== themeBtn) openPop(false);
});

/* ===== 打赏弹层 ===== */
const tipBtn = document.getElementById('tipBtn');
const tipMask = document.getElementById('tipMask');
const tipClose = document.getElementById('tipClose');
const toast = document.getElementById('toast');
let toastTimer = null;

function openTip(open) {
    tipMask.hidden = !open;
    document.body.style.overflow = open ? 'hidden' : '';
    if (open) tipClose.focus();
}

tipBtn.addEventListener('click', () => openTip(true));
tipClose.addEventListener('click', () => openTip(false));
tipMask.addEventListener('click', e => {
    if (e.target === tipMask) openTip(false);
});

/* 两张收款码各自容错：没放好时不显示破图，改用同位置的虚线占位 */
document.querySelectorAll('.qr-item').forEach(item => {
    const img = item.querySelector('.qr-img');
    const fallback = item.querySelector('.qr-fallback');

    function showFallback() {
        img.hidden = true;
        fallback.classList.add('show');
    }

    img.addEventListener('error', showFallback);
    img.addEventListener('load', () => {
        if (!img.naturalWidth) return;
        img.hidden = false;
        fallback.classList.remove('show');
    });

    /* 脚本执行时图片可能已经加载失败，补一次判断 */
    if (img.complete && img.naturalWidth === 0) showFallback();
});

function showToast(msg) {
    toast.textContent = msg;
    toast.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
        toast.hidden = true;
    }, 2200);
}

/* ===== 错题集（错词 / 正确词） ===== */
const MISTAKE_KEY = 'xm_note_mistakes_v1';
let mistakes = [];
try {
    mistakes = JSON.parse(localStorage.getItem(MISTAKE_KEY) || '[]') || [];
} catch (err) {
    mistakes = [];
}

const mistakeMask = document.getElementById('mistakeMask');
const mistakeClose = document.getElementById('mistakeClose');
const mistakeBtn = document.getElementById('mistakeBtn');
const mistakeBody = document.getElementById('mistakeBody');
const mistakeEmpty = document.getElementById('mistakeEmpty');
const mistakeDownload = document.getElementById('mistakeDownload');

function escapeHtml(str) {
    return String(str == null ? '' : str)
        .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

function saveMistakes() {
    try {
        localStorage.setItem(MISTAKE_KEY, JSON.stringify(mistakes));
    } catch (err) { /* 存不了就只在本次有效 */
    }
}

function renderMistakeTable() {
    if (!mistakeBody) return;
    mistakeBody.innerHTML = mistakes.map((m, i) =>
        '<tr><td class="m-idx">' + (i + 1) + '</td>' +
        '<td class="m-wrong">' + escapeHtml(m.wrong) + '</td>' +
        '<td class="m-right">' + escapeHtml(m.right) + '</td></tr>'
    ).join('');
    if (mistakeEmpty) mistakeEmpty.hidden = mistakes.length > 0;
    if (mistakeDownload) mistakeDownload.disabled = mistakes.length === 0;
}

/* 把答错的那几个词记进来；同一个正确词只留一条，错法更新为最新 */
function addMistakes(pairs) {
    if (!pairs || !pairs.length) return;
    let changed = false;
    pairs.forEach(p => {
        const hit = mistakes.find(m => String(m.right).toLowerCase() === String(p.right).toLowerCase());
        if (hit) {
            if (hit.wrong !== p.wrong) {
                hit.wrong = p.wrong;
                changed = true;
            }
        } else {
            mistakes.push({wrong: p.wrong, right: p.right});
            changed = true;
        }
    });
    if (changed) {
        saveMistakes();
        renderMistakeTable();
    }
}

function openMistakes(open) {
    if (!mistakeMask) return;
    mistakeMask.hidden = !open;
    document.body.style.overflow = open ? 'hidden' : '';
    if (open) {
        renderMistakeTable();
        if (mistakeClose) mistakeClose.focus();
    }
}

/* 下载成 txt：一行一条，制表符分隔 */
function downloadMistakes() {
    if (!mistakes.length) {
        if (typeof showToast === 'function') showToast('错题集还是空的');
        return;
    }
    const lines = ['序号\t错误单词\t正确单词'];
    mistakes.forEach((m, i) => lines.push((i + 1) + '\t' + m.wrong + '\t' + m.right));
    const text = '\uFEFF' + lines.join('\r\n') + '\r\n';        // 带 BOM，记事本打开不乱码

    const blob = new Blob([text], {type: 'text/plain;charset=utf-8'});
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = '错题集.txt';
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1500);
}

if (mistakeBtn) mistakeBtn.addEventListener('click', () => openMistakes(true));
if (mistakeClose) mistakeClose.addEventListener('click', () => openMistakes(false));
if (mistakeMask) mistakeMask.addEventListener('click', e => {
    if (e.target === mistakeMask) openMistakes(false);
});
if (mistakeDownload) mistakeDownload.addEventListener('click', downloadMistakes);

renderMistakeTable();

/* Esc 关闭主题浮层 / 打赏弹层 / 错题集 */
document.addEventListener('keydown', e => {
    if (e.key !== 'Escape') return;
    openPop(false);
    if (!tipMask.hidden) openTip(false);
    if (mistakeMask && !mistakeMask.hidden) openMistakes(false);
});


async function loadIpa() {
    const res = await fetch('./dict/ipa.json', {cache: 'no-store'});
    if (!res.ok) throw new Error('HTTP ' + res.status);
    const json = await res.json();
    if (!json || typeof json !== 'object') throw new Error('返回内容不是合法 JSON');
    return json;
}

function showError(msg) {
    const host = document.getElementById('board');
    const isFile = location.protocol === 'file:';
    const url = (function () {
        try {
            return new URL('./dict/ipa.json', document.baseURI).href;
        } catch (e) {
            return './dict/ipa.json';
        }
    })();
    const tip = isFile
        ? '当前是用 file:// 直接双击打开的，浏览器安全策略会拦截对本地文件的 fetch 请求（地址没错，请求被拦下）。<br>请用本地服务器打开页面，例如在页面所在目录执行：'
        : '服务器没有返回可用内容.';
    const cmd = isFile
        ? '<pre class="err-cmd">cd 页面所在目录\npython3 -m http.server 8000\n# 浏览器打开 http://localhost:8000/小莓笔记.html</pre>'
        : '';
    host.innerHTML =
        '<div class="board-error">' +
        '<p class="err-title">未能加载数据</p>' +
        '<p class="err-msg">' + esc(msg) + '</p>' +
        '<p class="err-url">实际请求地址：' + esc(url) + '</p>' +
        '<p class="err-tip">' + tip + '</p>' +
        cmd +
        '<button class="retry-btn" id="retryBtn" type="button">重新加载</button>' +
        '</div>';
    const btn = document.getElementById('retryBtn');
    if (btn) btn.addEventListener('click', boot);
}

let ipaData = null;                 // 首次读到的音标数据，回点“48个国际音标”时直接复用

async function boot() {
    const host = document.getElementById('board');
    const head = document.querySelector('.board-head');
    if (head) head.style.display = '';       // 重新加载时把头部放回来
    host.innerHTML = '<div class="board-loading">正在读取…</div>';
    try {
        const data = await loadIpa();
        ipaData = data;
        renderBoard(data);
        requestAnimationFrame(syncVBar);
    } catch (err) {
        console.error('[ipa] 读取失败：', err);
        showError(err && err.message ? err.message : String(err));
    }
}

const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g,
    c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;'}[c]));

/* 喇叭图标：纯矢量，放大到任意倍率都清晰 */
const SPEAKER_SVG =
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7"' +
    ' stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
    '<path d="M11.4 5.3 6.7 9.2H4.1a1.1 1.1 0 0 0-1.1 1.1v3.4a1.1 1.1 0 0 0 1.1 1.1h2.6l4.7 3.9a.65.65 0 0 0 1.06-.5V5.8a.65.65 0 0 0-1.06-.5Z" fill="currentColor" stroke-width="1.2"/>' +
    '<path d="M15.7 9.1a4.1 4.1 0 0 1 0 5.8"/>' +
    '<path d="M18.4 6.3a8 8 0 0 1 0 11.4"/>' +
    '</svg>';

function cardHTML(it) {
    const tag = [it.subType, it.length || it.voicing].filter(Boolean).join(' · ');
    const ex = it.example || {};
    const word = ex.word || '';
    return '<article class="ipa-card" data-word="' + esc(word) + '" title="点击听发音">' +
        '<div class="ipa-symbol">' + esc(it.symbol) + '</div>' +
        '<div class="ipa-tag">' + esc(tag) + '</div>' +
        '<div class="ipa-ex"><b>' + esc(word) + '</b><span>' + esc(ex.ipa || '') + '</span></div>' +
        '<div class="ipa-zh">' + esc(ex.zh || '') + '</div>' +
        '<span class="ipa-say" role="button" tabindex="0" aria-label="朗读 ' + esc(word) + '" title="朗读">' +
        SPEAKER_SVG +
        '</span>' +
        '</article>';
}

/* 分类：元音 → 长元音 / 短元音 / 双元音；辅音 → 爆破音 / 摩擦音 … */
const SUB_ORDER = ['长元音', '短元音', '双元音', '单元音',
    '爆破音', '摩擦音', '破擦音', '鼻音', '舌侧音', '近音', '半元音'];

function categoryOf(it) {
    if (it.type === '元音') {
        if (/双元音/.test(it.subType || '')) return '双元音';
        if (it.length === '长') return '长元音';
        if (it.length === '短') return '短元音';
        return it.subType || '单元音';
    }
    return it.subType || it.type;
}

/* type -> Map(细分分类 -> 卡片) */
function groupByType(data) {
    const types = new Map();
    Object.values(data).forEach(arr => {
        if (!Array.isArray(arr)) return;
        arr.forEach(item => {
            if (!item || !item.type || !item.symbol) return;
            if (!types.has(item.type)) types.set(item.type, new Map());
            const subs = types.get(item.type);
            const cat = categoryOf(item);
            if (!subs.has(cat)) subs.set(cat, []);
            subs.get(cat).push(item);
        });
    });
    return types;
}

function sortSubs(subs) {
    return Array.from(subs).sort((a, b) => {
        const ia = SUB_ORDER.indexOf(a[0]);
        const ib = SUB_ORDER.indexOf(b[0]);
        return (ia < 0 ? 99 : ia) - (ib < 0 ? 99 : ib);
    });
}

function renderBoard(data) {
    const host = document.getElementById('board');
    const types = groupByType(data);
    let total = 0;

    if (!types.size) {
        host.innerHTML = '<div class="board-empty">dict/ipa.json 里没有可用的音标数据</div>';
        return;
    }

    host.innerHTML = Array.from(types).map(([type, subs]) => {
        const subArr = sortSubs(subs);
        const typeCount = subArr.reduce((n, [, items]) => n + items.length, 0);
        total += typeCount;

        const body = subArr.map(([cat, items]) =>
            '<div class="subcat">' +
            '<div class="subcat-head"><h3>' + esc(cat) + '</h3><b>' + items.length + '</b><i></i></div>' +
            '<div class="cards">' + items.map(cardHTML).join('') + '</div>' +
            '</div>'
        ).join('');

        return '<section class="group">' +
            '<div class="group-head"><h2>' + esc(type) + '</h2><b>' + typeCount + ' 个</b><i></i></div>' +
            body +
            '</section>';
    }).join('');

    const count = document.getElementById('rootCount');
    if (count) count.textContent = total;
}

/* 点击卡片（或右下角喇叭）朗读示例单词；只绑定一次，重新加载也不会重复触发 */
const boardEl = document.getElementById('board');

/* ===== 发音：用 <audio> 播放单词音频（浏览器解码出声，不依赖系统语音包） ===== */

/* 音频源，按顺序尝试：type=2 美音，type=1 英音 */
const VOICE_SOURCES = [
    'https://dict.youdao.com/dictvoice?audio={w}&type=2',
    'https://dict.youdao.com/dictvoice?audio={w}&type=1'
];

let currentAudio = null;   // 正在播放的音频，切换单词时先停掉
let currentCard = null;    // 正在发声的卡片，播完要把它的喇叭恢复原样

/* 还原卡片右下角喇叭的强调背景 */
function resetSpeaker() {
    if (currentCard) {
        currentCard.classList.remove('speaking');
        currentCard = null;
    }
}

/* 停掉当前音频，并还原喇叭背景 */
function stopAudio() {
    if (currentAudio) {
        currentAudio.pause();
        currentAudio = null;
    }
    resetSpeaker();
}

/**
 * 播放单词音频
 * @param {string} word 卡片上的英文单词
 * @param {number} idx  第几个音源（失败时依次往后试）
 */
function playWord(word, idx, card) {
    if (!word) return;
    const i = idx || 0;
    if (i >= VOICE_SOURCES.length) {
        console.warn('[发音] 所有音频源都播放失败：' + word);
        showToast('发音加载失败，请检查网络后重试');
        resetSpeaker();                         // 播放失败也要还原喇叭背景
        return;
    }

    const url = VOICE_SOURCES[i].replace('{w}', encodeURIComponent(word));
    const audio = new Audio(url);
    audio.preload = 'auto';
    currentAudio = audio;

    audio.addEventListener('playing', () => console.log('[发音] 开始播放：' + word + '  ' + url));

    /* 播完：还原这张卡片喇叭的背景（只在它仍是当前发声卡片时才动，避免切歌后又把新卡还原） */
    audio.addEventListener('ended', () => {
        console.log('[发音] 播放结束：' + word);
        if (currentAudio === audio) {
            currentAudio = null;
            if (currentCard === card) resetSpeaker();
        }
    });

    audio.addEventListener('error', () => {
        console.warn('[发音] 第 ' + (i + 1) + ' 个音频源失败，换下一个：' + url);
        playWord(word, i + 1, card);            // 换下一个音源重试
    });

    /* play() 必须在用户点击的调用链里，返回的 Promise 失败也要兜住 */
    const p = audio.play();
    if (p && p.catch) {
        p.catch(err => {
            if (err && err.name === 'AbortError') return;   // 自己切歌打断的，不算失败
            console.warn('[发音] play() 被拒绝：' + err.name + ' · ' + err.message);
            playWord(word, i + 1, card);
        });
    }
}

function speakCard(card) {
    const word = card.dataset.word;
    if (!word) return;

    stopAudio();                                                    // 先停掉上一段并还原上一张卡的喇叭

    /* 卡片脉冲高亮 + 喇叭点亮 */
    card.classList.remove('speaking');
    void card.offsetWidth;
    card.classList.add('speaking');
    currentCard = card;

    playWord(word, 0, card);                                        // 播放这个单词的音频
}

boardEl.addEventListener('click', e => {
    const card = e.target.closest('.ipa-card');
    if (!card) return;
    /* 取出这张卡片上的单词并打印到控制台 */
    const word = card.dataset.word || '';
    console.log('[知识卡] 单词：' + word);
    speakCard(card);
});

/* 键盘操作喇叭：Enter / 空格 */
boardEl.addEventListener('keydown', e => {
    if (e.key !== 'Enter' && e.key !== ' ') return;
    const say = e.target.closest('.ipa-say');
    if (!say) return;
    e.preventDefault();
    const card = say.closest('.ipa-card');
    if (card) speakCard(card);
});

/* 音标节点：<a> 不带 href 自身不会跳转，这里只兜一层，防止以后补了 href 又点走 */
document.getElementById('rootNode').addEventListener('click', e => e.preventDefault());

/* ===== 左1 多级目录：父节点展开 / 收起 ===== */
document.querySelectorAll('.node-parent').forEach(btn => {
    btn.addEventListener('click', e => {
        e.preventDefault();
        const open = btn.getAttribute('aria-expanded') === 'true';
        const branch = document.getElementById(btn.dataset.branch);
        btn.setAttribute('aria-expanded', String(!open));
        if (branch) branch.dataset.open = String(!open);
    });
});

/* 末级节点文字 → 课程代码 */
const LEAF_CODE = {
    '三年级': 'small3',
    '四年级': 'small4',
    '五年级': 'samll5',
    '六年级': 'small6',
    '初一': 'primary1',
    '初二': 'primary2',
    '初三': 'primary3',
    '高一': 'high1',
    '高二': 'high2',
    '高三': 'high3',
    '四级': "4ji",
    '六级': "6ji",
    '成人英语': 'adult'
};

/* 数 JSON 里的数据条数：数组看长度，对象则把各数组字段的长度相加 */
function countRecords(json) {
    if (Array.isArray(json)) return json.length;
    if (json && typeof json === 'object') {
        const lists = Object.values(json).filter(Array.isArray);
        if (lists.length) return lists.reduce((sum, list) => sum + list.length, 0);
        return Object.keys(json).length;
    }
    return 0;
}

/* 把条数渲染到该节点的最右侧 */
function renderNodeCount(node, count) {
    // 没有有效条数就不显示（不占位、不留空胶囊）
    if (count === null || count === undefined) {
        const old = node.querySelector('.node-count');
        if (old) old.remove();
        return;
    }
    let badge = node.querySelector('.node-count');
    if (!badge) {
        badge = document.createElement('span');
        badge.className = 'node-count';
        node.appendChild(badge);
    }
    badge.textContent = count;
}

/* 同一个课程在不同电脑上可能起了不同文件名，这里按顺序试，哪个能读到就用哪个 */
const LEAF_FILE_ALIAS = {
    'small3': ['small3', 'samll3', 'grade3', '三年级'],
    'small4': ['small4', 'samll4', 'grade4', '四年级'],
    'samll5': ['samll5', 'small5', 'grade5', '五年级'],
    'small6': ['small6', 'samll6', 'grade6', '六年级'],
    'primary1': ['primary', 'primary1', 'chuyi1', 'junior1', '初1', '七年级', '7年级', 'grade7', '初一'],
    'primary2': ['primary2', 'chuyi2', 'junior2', '初二'],
    'primary3': ['primary3', 'chuyi3', 'junior3', '初三'],
    'high1': ['high1', 'gaoyi1', 'senior1', '高一'],
    'high2': ['high2', 'gaoyi2', 'senior2', '高二'],
    'high3': ['high3', 'gaoyi3', 'senior3', '高三'],
    '4ji': ['4ji', 'cet4', 'band4', 'level4', '四级'],
    '6ji': ['6ji', 'cet6', 'band6', 'level6', '六级'],
    'adult': ['adult', 'adultEnglish', '成人英语']
};

/* 名字归一化：去掉扩展名、空格、连字符、下划线和括号，统一小写，方便比对 */
function normalizeName(v) {
    return String(v).replace(/\.json$/i, '').toLowerCase().replace(/[\s_\-（）()]/g, '');
}

/* 尽量列出 dict 目录里真实存在的 json（部分静态服务器支持列目录，不支持时返回空数组） */
async function listDictFiles() {
    try {
        const res = await fetch('./' + 'dict/', {cache: 'no-store'});   // 拆开写，避免打包器把目录当成文件去跟随
        if (!res.ok) return [];
        const html = await res.text();
        return [...html.matchAll(/href="([^"]+?\.json)"/gi)]
            .map(m => {
                const raw = m[1].split('/').pop();
                try {
                    return decodeURIComponent(raw);
                } catch (err) {
                    return raw;
                }
            })
            .filter(Boolean);                          // 保留原始文件名，请求时原样使用
    } catch (err) {
        return [];                                  // 目录列不出来，后面改按候选名逐个试
    }
}

/* 在真实文件列表里给这个节点找文件：先比归一化后的完整名字，再比包含关系 */
function pickDictFile(code, text, files) {
    if (!files.length) return null;
    const keys = [...new Set([...(LEAF_FILE_ALIAS[code] || []), code, text])].map(normalizeName);

    for (const key of keys) {
        const hit = files.find(f => normalizeName(f) === key);
        if (hit) return hit;
    }
    for (const key of keys) {
        if (key.length < 3) continue;               // 太短的键容易误命中
        const hit = files.find(f => normalizeName(f).includes(key));
        if (hit) return hit;
    }
    return null;
}

/* 一个节点可能对应的文件名写法：加分隔符、数字补零、首字母大写等 */
function buildNameVariants(code, text) {
    const variants = [...(LEAF_FILE_ALIAS[code] || []), code, text];
    const m = code.match(/^(.*?)(\d+)$/);           // 拆成前缀 + 数字，例如 primary + 1
    if (m) {
        const prefix = m[1];
        const num = m[2];
        const prefixes = [prefix, prefix.charAt(0).toUpperCase() + prefix.slice(1)];
        const nums = num.length < 2 ? [num, '0' + num] : [num];   // 补零写法，如 primary01
        prefixes.forEach(p => nums.forEach(n => {
            variants.push(p + n, p + '-' + n, p + '_' + n, p + ' ' + n);
        }));
    }
    return [...new Set(variants)];
}

/* 宽松解析：标准 JSON 解析失败时，先清 BOM，再去掉多余的尾逗号重试 */
function parseLoose(text) {
    const clean = String(text).replace(/^\uFEFF/, '');
    try {
        return JSON.parse(clean);
    } catch (err) {
        return JSON.parse(clean.replace(/,\s*([}\]])/g, '$1'));
    }
}

/* 按文件名读一个 json：文件不存在返回 null，内容不是合法 JSON 也返回 null 并提示 */
async function fetchJson(name) {
    // 目录里拿到的名字已带扩展名（可能大写、可能带空格），先原样请求；否则再试 .json / .JSON
    const candidates = /\.json$/i.test(name) ? [name]
        : [name + '.json', name + '.JSON', name + ' .json', name + ' .JSON'];

    for (const file of candidates) {
        try {
            const res = await fetch('./dict/' + encodeURIComponent(file), {cache: 'no-store'});
            if (!res.ok) continue;
            const text = await res.text();
            try {
                return {name: file.replace(/\.json$/i, ''), json: parseLoose(text)};
            } catch (err) {
                console.warn('[条数] ' + file + ' 存在但内容不是合法 JSON：' + err.message);
                return null;
            }
        } catch (err) {
            // 换下一个写法
        }
    }
    return null;
}

/* 算出条数并渲染到该节点最右侧 */
function applyCount(leaf, text, got) {
    const total = countRecords(got.json);
    renderNodeCount(leaf, total);
    leaf.dataset.dictFile = got.name;          // 记下实际文件名，点击加载时优先用它
    console.log('[条数] ' + text + '（' + got.name + '.json）：' + total);
}

/* 页面打开后就把 12 个末级节点的数据条数取回来，不需要点击 */
(async function loadAllCounts() {
    const files = await listDictFiles();             // 先拿到 dict 里真实的文件名
    if (files.length) console.info('[条数] dict 目录里的 json：' + files.map(f => f + '.json').join('、'));

    const usedFiles = new Set();                     // 已经被某个节点用掉的文件
    const pending = [];                              // 还没读到数据的节点

    for (const leaf of document.querySelectorAll('.lv3, .lv2-leaf, .leaf-root')) {
        const text = (leaf.dataset.leaf || leaf.textContent).trim();
        const code = LEAF_CODE[text];
        if (!code) continue;

        // 第一步：按目录里真实文件名模糊匹配（能容忍大小写、空格、连字符等差异）
        const picked = pickDictFile(code, text, files);
        let got = picked ? await fetchJson(picked) : null;
        if (got) usedFiles.add(normalizeName(picked));

        // 第二步：没匹配上（或目录列不出来）就按候选名一个个试
        if (!got) {
            for (const name of buildNameVariants(code, text)) {
                if (picked && normalizeName(name) === normalizeName(picked)) continue;
                got = await fetchJson(name);
                if (got) {
                    usedFiles.add(normalizeName(name));
                    break;
                }
            }
        }

        if (got) applyCount(leaf, text, got);
        else pending.push({leaf, text, code});
    }

    // 第三步：还没读到的节点，若 dict 里正好只剩同样数量的没用过的 json，就按顺序一一配对
    if (files.length && pending.length) {
        const leftovers = files.filter(f => !usedFiles.has(normalizeName(f)) && normalizeName(f) !== 'ipa');
        if (leftovers.length === pending.length) {
            for (let i = 0; i < pending.length; i++) {
                const got = await fetchJson(leftovers[i]);
                if (got) applyCount(pending[i].leaf, pending[i].text, got);
                else console.info('[条数] ' + pending[i].text + '（' + pending[i].code + '）在 dict 里没有找到可读的 json');
            }
            return;
        }
    }
    pending.forEach(p => console.info('[条数] ' + p.text + '（' + p.code + '）在 dict 里没有找到可读的 json'));
})();

/* ===== 顶部加载进度条 + 课程数据缓存 ===== */
const nodeCache = new Map();                   // 课程代码 → 已加载好的 json 数据
const loadbar = document.getElementById('loadbar');
const loadbarFill = document.getElementById('loadbarFill');
const loadbarText = document.getElementById('loadbarText');

/* 把百分比画到进度条上（0～100） */
function paintProgress(v) {
    const num = Math.max(0, Math.min(100, Math.round(v)));
    loadbarFill.style.width = num + '%';
    loadbarText.textContent = num + '%';
}

/* 点击末级节点时：把该课程的 json 加载到缓存，右1 中心的进度条用百分号显示加载进度 */
function loadCourseToCache(code, fileName) {
    /* 缓存里已经有这份数据：留空，既不显示进度条，也不再发请求 */
    if (nodeCache.has(code)) return Promise.resolve(nodeCache.get(code));

    loadbar.classList.add('show');
    paintProgress(0);

    let finished = false;                      // 请求是否已结束
    let shown = 0;                             // 当前显示的百分比
    let last = performance.now();
    let rafId = 0;

    /* 逐帧连续推进：加载中按固定速度爬到 96%，请求结束后用 0.25s 走满 100%，不回弹不跳格 */
    const frame = now => {
        const dt = Math.min(0.06, (now - last) / 1000);
        last = now;

        const ceiling = finished ? 100 : 96;
        const rate = finished ? Math.max(20, (100 - shown) / 0.25) : 90;   // 单位：百分点/秒
        shown = Math.min(ceiling, shown + rate * dt);
        paintProgress(shown);

        if (finished && shown >= 100) return;                                // 到顶就停，交给收尾
        rafId = requestAnimationFrame(frame);
    };
    rafId = requestAnimationFrame(frame);

    return new Promise(resolve => {
        /* 收尾：等进度到 100% 后停一下再淡出 */
        function end() {
            finished = true;
            const waitFull = () => {
                if (shown < 100) return setTimeout(waitFull, 60);
                cancelAnimationFrame(rafId);
                setTimeout(() => {
                    loadbar.classList.remove('show');
                    resolve(nodeCache.get(code) || null);
                }, 240);
            };
            waitFull();
        }

        const name = String(fileName || code).replace(/\.json$/i, '');
        const xhr = new XMLHttpRequest();
        xhr.open('GET', './dict/' + encodeURIComponent(name) + '.json', true);

        xhr.onload = () => {
            if (xhr.status >= 200 && xhr.status < 300) {
                try {
                    nodeCache.set(code, parseLoose(xhr.responseText));   // 加载完成，放进缓存
                } catch (err) {
                    console.warn('[缓存] ' + code + ' 内容不是合法 JSON：' + err.message);
                }
            } else {
                console.info('[缓存] ' + code + ' 读取失败：HTTP ' + xhr.status);
            }
            end();
        };
        xhr.onerror = () => {
            console.info('[缓存] ' + code + ' 网络请求失败');
            end();
        };
        xhr.send();
    });
}

/* ===== 右1 中心：从缓存里随机抽一条数据渲染成单词卡 ===== */
const wordCard = document.getElementById('wordCard');
const wcImg = document.getElementById('wcImg');
const wcZh = document.getElementById('wcZh');
const wcPh = document.getElementById('wcPh');
const wcBlanks = document.getElementById('wcBlanks');

/* 把 json 里所有带 chinese / phonetic / english 的记录收集起来 */
function collectRecords(json) {
    const out = [];
    const walk = v => {
        if (Array.isArray(v)) {
            v.forEach(walk);
            return;
        }
        if (!v || typeof v !== 'object') return;
        if ('chinese' in v || 'phonetic' in v || 'english' in v) {
            out.push(v);
            return;
        }
        Object.values(v).forEach(walk);
    };
    walk(json);
    return out;
}

/* english 里有几个单词就切成几个 */
function splitWords(v) {
    if (Array.isArray(v)) return v.flatMap(splitWords);
    if (v && typeof v === 'object') return Object.values(v).flatMap(splitWords);
    return String(v == null ? '' : v).split(/[\s,，、;；/]+/).filter(Boolean);
}

/* img 目录里的图片清单（只探一次，之后复用） */
let imgFiles = null;

async function listImgFiles() {
    if (imgFiles) return imgFiles;
    try {
        const res = await fetch('./' + 'img/', {cache: 'no-store'});   // 拆开写，避免打包器把目录当文件
        if (!res.ok) {
            imgFiles = [];
            return imgFiles;
        }
        const html = await res.text();
        imgFiles = [...html.matchAll(/href="([^"]+?\.jpe?g)"/gi)].map(m => {
            const raw = m[1].split('/').pop();
            try {
                return decodeURIComponent(raw);
            } catch (err) {
                return raw;
            }
        });
    } catch (err) {
        imgFiles = [];
    }
    return imgFiles;
}

/* 试一下这个地址有没有图片 */
function testImage(url) {
    return new Promise(res => {
        const im = new Image();
        im.onload = () => res(url);
        im.onerror = () => res('');
        im.src = url;
    });
}

/* 在 img 里随机挑一张 jpg */
async function pickRandomImage() {
    const files = await listImgFiles();
    if (files.length) {
        return './img/' + encodeURIComponent(files[Math.floor(Math.random() * files.length)]);
    }
    /* 目录列不出来时，退而尝试 img/1.jpg … img/12.jpg */
    const nums = [...Array(12).keys()].map(i => i + 1).sort(() => Math.random() - 0.5);
    for (const n of nums) {
        const ok = await testImage('./img/' + n + '.jpg');
        if (ok) return ok;
    }
    return '';
}

/* 保底发音：浏览器没有说话能力时，用页面已有的有道发音播这句 */
function playFallbackVoice(text, onDone) {
    let i = 0;
    let finished = false;
    const end = () => {
        if (finished) return;
        finished = true;
        if (onDone) onDone();
    };
    const next = () => {
        if (i >= VOICE_SOURCES.length) {
            console.warn('[朗读] 原生语音和在线发音都没能发声：' + text);
            end();
            return;
        }
        const url = VOICE_SOURCES[i++].replace('{w}', encodeURIComponent(text));
        const audio = new Audio(url);
        audio.preload = 'auto';
        audio.addEventListener('playing', () => console.log('[朗读] 在线发音开始：' + text));
        audio.addEventListener('ended', end);                 // 播完才算完成
        audio.addEventListener('error', next);
        const p = audio.play();
        if (p && p.catch) {
            p.catch(err => {
                if (err && err.name !== 'AbortError') next();
            });
        }
    };
    next();
}

/* 在用户点击的当下把语音引擎唤醒一次，否则异步拿到数据后再 speak 常常一声不出 */
function unlockSpeech() {
    if (!('speechSynthesis' in window)) return;
    try {
        const blank = new SpeechSynthesisUtterance(' ');
        blank.volume = 0;
        blank.lang = 'en-US';
        window.speechSynthesis.speak(blank);
        window.speechSynthesis.cancel();
    } catch (err) { /* 不支持就算了，后面会走在线发音 */
    }
}

/* 左1 的锁定开关：语音播放期间整棵树不可点 */
let treeBusy = false;

function setTreeBusy(busy) {
    treeBusy = !!busy;
    const tree = document.querySelector('.tree');
    if (tree) tree.classList.toggle('is-busy', treeBusy);
}

/* 用浏览器自带的语音把 english 读出来；真没声音就自动换成在线发音
   返回 Promise：朗读（或播放）真正结束才 resolve，用来卡住左1 的锁定 */
function speakEnglish(text) {
    return new Promise(resolve => {
        if (!text) {
            resolve();
            return;
        }

        let done = false;
        let fallbackStarted = false;
        const finish = () => {
            if (done) return;
            done = true;
            clearTimeout(guard);
            resolve();
        };
        /* 万一 onend / ended 都没来（浏览器抽风），12 秒后也要解锁 */
        const guard = setTimeout(finish, 12000);

        const startFallback = () => {
            if (fallbackStarted || done) return;
            fallbackStarted = true;
            playFallbackVoice(text, finish);
        };

        const synth = window.speechSynthesis;
        const canSpeak = synth && typeof SpeechSynthesisUtterance === 'function';
        if (!canSpeak) {
            startFallback();
            return;
        }

        try {
            synth.cancel();                                     // 先停掉上一次没读完的

            /* 引擎里一个语音都没有（常见于 WebView / 没装英文语音包），直接走在线发音 */
            const voices = synth.getVoices ? synth.getVoices() : [];
            if (voices && voices.length === 0) {
                console.warn('[朗读] 浏览器没有可用语音，改用在线发音');
                startFallback();
                return;
            }

            let started = false;
            const utter = new SpeechSynthesisUtterance(text);
            utter.lang = 'en-US';
            utter.rate = 0.9;
            utter.onstart = () => {
                started = true;
                console.log('[朗读] 浏览器语音开始：' + text);
            };
            utter.onend = finish;                               // 读完 → 解锁
            utter.onerror = e => {
                console.warn('[朗读] 浏览器语音出错：' + (e && e.error));
                if (started) finish(); else startFallback();
            };

            /* Chrome 里 cancel() 紧接着 speak() 会被吞掉，让一拍再读 */
            setTimeout(() => {
                try {
                    synth.speak(utter);
                } catch (err) {
                    startFallback();
                }
            }, 90);

            /* 兜底：连一秒都没开始读，说明这台机器没有语音能力 */
            setTimeout(() => {
                if (!started) startFallback();
            }, 1200);
        } catch (err) {
            startFallback();
        }
    });
}

/* ===== 每份 json 各记一份答题正确率 ===== */
const ACC_KEY = 'xm_note_accuracy_v1';
let accStats = {};                                   // 只在本次打开期间累计，刷新即清零
try {
    localStorage.removeItem(ACC_KEY);
} catch (err) { /* 清掉旧版本存过的记录 */
}

let currentCourseCode = '';

function accPct(code) {
    const s = accStats[code];
    if (!s || !s.total) return 0;
    return Math.round((s.right / s.total) * 100);
}

function renderAccuracy(code) {
    const box = document.getElementById('accBox');
    const wrap = document.getElementById('accWrap');
    if (!box || !wrap || !code) return;
    const s = accStats[code] || {right: 0, total: 0};
    box.textContent = '正确率 ' + accPct(code) + '%';
    box.title = '答对 ' + s.right + ' 题 / 共答 ' + s.total + ' 题';
    wrap.classList.add('show');
}

function hideAccuracy() {
    const wrap = document.getElementById('accWrap');
    if (wrap) wrap.classList.remove('show');
}

/* 判一次题就记一次：对错都算作答 */
function recordAnswer(code, ok) {
    if (!code) return;
    const s = accStats[code] || (accStats[code] = {right: 0, total: 0});
    s.total += 1;
    if (ok) s.right += 1;
    renderAccuracy(code);
}

/* 右12 键盘上把刚敲进去的那个字母淡淡亮一下，输完就还原 */
let keyLitTimer = 0;

function lightKey(ch) {
    const pad = document.getElementById('keypad');
    if (!pad) return;

    clearTimeout(keyLitTimer);
    pad.querySelectorAll('.kp-key.lit').forEach(k => k.classList.remove('lit'));

    const letter = String(ch || '').replace(/[^a-zA-Z]/g, '').slice(-1);
    if (!letter) return;

    const key = pad.querySelector('.kp-key[data-k="' + letter.toUpperCase() + '"]');
    if (!key) return;
    key.classList.add('lit');

    /* 这个字母写完之后自己淡回去，不用等下一个键 */
    keyLitTimer = setTimeout(() => {
        pad.querySelectorAll('.kp-key.lit').forEach(k => k.classList.remove('lit'));
    }, 420);
}

/* 键盘的显隐：点开课程、正式去加载数据之前就出来 */
function showKeypad(on) {
    const pad = document.getElementById('keypad');
    if (pad) pad.classList.toggle('show', !!on);
}

/* ===== 右12：26 个字母键（QWERTY 三行，照物理键盘排） ===== */
(function buildKeypad() {
    const pad = document.getElementById('keypad');
    if (!pad) return;

    const ROWS = ['QWERTYUIOP', 'ASDFGHJKL', 'ZXCVBNM'];
    pad.innerHTML = ROWS.map(row =>
        '<div class="kp-row">' +
        [...row].map(ch => `<button type="button" class="kp-key" data-k="${ch}">${ch}</button>`).join('') +
        '</div>'
    ).join('');

    /* 按下按键时别把焦点从填空框上抢走，否则后面的字母会跑进别的格子 */
    pad.addEventListener('mousedown', e => {
        if (e.target.closest('.kp-key')) e.preventDefault();
    });

    /* 点键就往当前正在填的那个空里补一个字母 */
    pad.addEventListener('click', e => {
        const key = e.target.closest('.kp-key');
        if (!key || !wcBlanks) return;
        if (!wordCard || !wordCard.classList.contains('show')) return;

        const list = [...wcBlanks.querySelectorAll('.wc-blank')];
        if (!list.length) return;

        /* 有焦点的框就用它，否则挑第一个还空着的，再不行就第一格 */
        let target = list.includes(document.activeElement) ? document.activeElement
            : list.find(i => !i.value.trim()) || list[0];

        target.focus();
        target.value = (target.value || '') + key.dataset.k;
        target.classList.remove('wrong');
        target.dispatchEvent(new Event('input', {bubbles: true}));
        lightKey(key.dataset.k);                     // 键盘上对应的字母亮一下
    });
})();

/* 当前这一题：记录本身 + 它来自哪份数据（判对错、再抽一条都要用） */
let currentWordItem = null;
let currentWordJson = null;

/* 满屏烟花 */
function launchFireworks(duration) {
    const cv = document.createElement('canvas');
    cv.className = 'fireworks';
    document.body.appendChild(cv);

    const ctx = cv.getContext('2d');
    let W = 0, H = 0;
    const ratio = Math.min(window.devicePixelRatio || 1, 2);
    const fit = () => {
        W = window.innerWidth;
        H = window.innerHeight;
        cv.width = Math.round(W * ratio);
        cv.height = Math.round(H * ratio);
        ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    };
    fit();

    const COLORS = ['#FF2E4D', '#FF8FA3', '#FFD166', '#7BD389', '#8AB6F9', '#C9A7F5', '#FFA45B'];
    const parts = [];
    const burst = (x, y) => {
        const n = 54 + Math.floor(Math.random() * 40);
        const color = COLORS[Math.floor(Math.random() * COLORS.length)];
        const ring = 2 + Math.random() * 2.2;
        for (let i = 0; i < n; i++) {
            const a = (Math.PI * 2 * i) / n + Math.random() * 0.12;
            const sp = ring + Math.random() * 3.4;
            parts.push({
                x, y,
                vx: Math.cos(a) * sp, vy: Math.sin(a) * sp,
                life: 1, decay: 0.008 + Math.random() * 0.012,
                color, r: 1.2 + Math.random() * 1.8
            });
        }
    };

    const t0 = performance.now();
    let lastBurst = -999;
    let raf = 0;

    const tick = now => {
        const elapsed = now - t0;

        /* 用擦除的方式做拖尾，页面本身不会被盖住 */
        ctx.globalCompositeOperation = 'destination-out';
        ctx.fillStyle = 'rgba(0, 0, 0, 0.16)';
        ctx.fillRect(0, 0, W, H);
        ctx.globalCompositeOperation = 'lighter';

        if (elapsed < duration && now - lastBurst > 260) {
            lastBurst = now;
            burst(W * (0.12 + Math.random() * 0.76), H * (0.12 + Math.random() * 0.5));
        }

        for (let i = parts.length - 1; i >= 0; i--) {
            const p = parts[i];
            p.vy += 0.045;                    // 重力
            p.vx *= 0.985;
            p.vy *= 0.985;     // 空气阻力
            p.x += p.vx;
            p.y += p.vy;
            p.life -= p.decay;
            if (p.life <= 0) {
                parts.splice(i, 1);
                continue;
            }

            ctx.globalAlpha = Math.max(p.life, 0);
            ctx.fillStyle = p.color;
            ctx.beginPath();
            ctx.arc(p.x, p.y, p.r * (0.6 + p.life * 0.6), 0, Math.PI * 2);
            ctx.fill();
        }
        ctx.globalAlpha = 1;

        if (elapsed < duration || parts.length) {
            raf = requestAnimationFrame(tick);
        } else {
            cancelAnimationFrame(raf);
            cv.remove();
        }
    };
    raf = requestAnimationFrame(tick);
}

/* 拼出来的句子和记录里的 english 是否一致（忽略大小写、标点和多余空格） */
function normalizeSentence(t) {
    return String(t == null ? '' : t)
        .replace(/[.,!?;:"'’‘“”]/g, ' ')
        .replace(/\s+/g, ' ')
        .trim()
        .toLowerCase();
}

/* 逐个框判对错：错的框标红，返回整句是否全对 */
function judgeAnswer(list) {
    if (!currentWordItem) return null;
    const words = splitWords(currentWordItem.english).map(normalizeSentence);
    if (!words.length) return null;

    const typed = list.map(i => i.value.trim());

    /* 写错的词用大红色标出来（空着没写的框不算写错词） */
    list.forEach((input, i) => {
        const t = typed[i];
        const right = t !== '' && normalizeSentence(t) === (words[i] || '');
        input.classList.toggle('wrong', t !== '' && !right);
    });

    const allRight = typed.length === words.length &&
        typed.every((t, i) => normalizeSentence(t) === words[i]);
    return allRight ? 'right' : 'wrong';
}

/* 把这一题里写错的词挑出来（错误词 / 正确词） */
function collectWrongPairs(list) {
    if (!currentWordItem) return [];
    const words = splitWords(currentWordItem.english);
    const out = [];
    list.forEach((input, i) => {
        const typed = input.value.trim();
        const right = words[i] || '';
        if (typed && right && normalizeSentence(typed) !== normalizeSentence(right)) {
            out.push({wrong: typed, right: right});
        }
    });
    return out;
}

/* 答错：念一句提示，错词保持标红等用户改 */
function complainWrong() {
    speakEnglish("Unfortunately, that's wrong!");
}

/* 答对：满屏烟花 → 夸一句 → 再抽一条接着练 */
async function celebrateAndNext() {
    launchFireworks(2800);
    await speakEnglish("You're amazing!");
    if (currentWordJson) renderWordCard(currentWordJson, currentWordItem);
}

/* 填空时按空格表示这个词写完了，光标自动跳到下一个框 */
if (wcBlanks) {
    /* 用户开始改这个格，就先把红标撤掉 */
    wcBlanks.addEventListener('input', e => {
        if (e.target && e.target.classList) e.target.classList.remove('wrong');
        if (!e.isTrusted) return;                    // 虚拟键盘那一路自己点亮，避免互相清掉

        const letters = String(e.data || '').replace(/[^a-zA-Z]/g, '');
        lightKey(letters);                           // 有字母就点亮，删改则还原
    });

    wcBlanks.addEventListener('keydown', e => {
        if (e.isComposing) return;                       // 中文输入法正在选词，空格是选词键
        if (e.key !== ' ' && e.code !== 'Space') return;
        e.preventDefault();                              // 不要把空格打进框里

        const list = [...wcBlanks.querySelectorAll('.wc-blank')];
        const i = list.indexOf(e.target);
        if (i < 0) return;

        const next = list[i + 1];
        if (next) {
            e.target.classList.remove('wrong');
            next.focus();                                // 跳到下一个空
            if (next.select) next.select();
        } else {
            e.target.blur();                             // 最后一个也写完了，收起光标
            const verdict = judgeAnswer(list);
            if (verdict === 'right') {
                recordAnswer(currentCourseCode, true);     // 记一次答对
                celebrateAndNext();                        // 拼对了：烟花 + 夸奖 + 下一题
            } else if (verdict === 'wrong') {
                recordAnswer(currentCourseCode, false);    // 记一次答错
                addMistakes(collectWrongPairs(list));      // 错词 / 正确词写进错题集
                complainWrong();                           // 有错：念提示，把这几个词标红
            }
        }
    });
}

/* 渲染：第1行图片、第2行 chinese、第3行 phonetic、第4行填空横线 */
async function renderWordCard(json, avoid) {
    const records = collectRecords(json);
    if (!records.length || !wordCard) return;

    /* 有多条时就不再重复刚做过的那条 */
    const pool = records.length > 1 ? records.filter(r => r !== avoid) : records;
    const item = pool[Math.floor(Math.random() * pool.length)];

    currentWordItem = item;
    currentWordJson = json;

    wcZh.textContent = item.chinese == null ? '' : String(item.chinese);
    wcPh.textContent = item.phonetic == null ? '' : String(item.phonetic);

    /* english 有几个单词就生成几个只保留下横线的文本框 */
    const words = splitWords(item.english);
    wcBlanks.innerHTML = '';
    words.forEach(w => {
        const input = document.createElement('input');
        input.type = 'text';
        input.className = 'wc-blank';
        input.setAttribute('aria-label', '填写单词');
        input.style.width = Math.max(58, Math.min(180, w.length * 15 + 22)) + 'px';
        wcBlanks.appendChild(input);
    });

    wordCard.classList.remove('tall');
    wordCard.classList.add('show');

    /* 填空行数多、整块变高时收紧一点，保证仍然完整落在面板内 */
    const shellBox = document.querySelector('.board-shell');
    if (shellBox && wordCard.offsetHeight > shellBox.clientHeight * 0.88) {
        wordCard.classList.add('tall');
    }

    /* 数据已经渲染到右1，接着朗读 english 原文（播放完这个 Promise 才结束） */
    const spoken = words.length ? speakEnglish(words.join(' ')) : Promise.resolve();

    /* 图片从右1 的左上方飘到中心点 */
    const url = await pickRandomImage();
    if (url) {
        wcImg.src = url;
        wcImg.classList.remove('hide');
        wcImg.animate([
            {transform: 'translate(-170px, -130px) scale(.72)', opacity: 0},
            {transform: 'translate(0, 0) scale(1)', opacity: 1}
        ], {duration: 640, easing: 'cubic-bezier(.22, .82, .24, 1)', fill: 'both'});
    } else {
        wcImg.classList.add('hide');
        wcImg.removeAttribute('src');
    }

    return spoken;                       // 交回朗读任务，等它播完
}

/* 末级节点（三年级 / 初一 / 高一 / 四级 …）：不跳转，只切换选中态，并把文字翻译后打印到控制台 */
document.querySelectorAll('.lv3, .lv2-leaf, .leaf-root').forEach(leaf => {
    leaf.addEventListener('click', e => {
        e.preventDefault();
        if (treeBusy) return;                               // 上一段语音还在播，先不接受新的点击
        unlockSpeech();                                     // 借着这次点击把语音引擎唤醒
        setTreeBusy(true);                                  // 语音生成到播放结束之前，左1 全部子节点禁用
        document.querySelectorAll('.lv3, .lv2-leaf, .leaf-root').forEach(n => n.classList.remove('active'));
        leaf.classList.add('active');

        /* 取该子节点的文字，翻译后输出 */
        const text = (leaf.dataset.leaf || leaf.textContent).trim();
        const code = LEAF_CODE[text];
        console.log(code);

        /* 先把右1 的内容全部清空（标题、数据源、所有知识卡） */
        const scrollerEl = document.getElementById('boardScroller');
        if (scrollerEl) scrollerEl.scrollTop = 0;

        const headEl = document.querySelector('.board-head');
        if (headEl) headEl.style.display = 'none';           // 连标题、数据源一起收掉

        const host = document.getElementById('board');
        if (host) host.innerHTML = '';                        // 清空全部知识卡

        if (typeof syncVBar === 'function') syncVBar();       // 清空后收掉右侧滚动条

        showKeypad(true);                                    // 数据开始加载之前，键盘先出来
        currentCourseCode = code;
        renderAccuracy(code);                                // 左上角显示这份 json 的历史正确率

        /* 顶部显示加载进度条，并把该课程的数据加载到缓存 */
        loadCourseToCache(code, leaf.dataset.dictFile || code)
            .then(json => {
                if (json) return renderWordCard(json);   // 数据到手后随机抽一条渲染到右1 中心
                return null;
            })
            .catch(err => console.warn('[朗读] 渲染或朗读中断：', err))
            .finally(() => setTreeBusy(false));          // 播放结束（或失败）解除禁用
    });
});

/* 回点“48个国际音标”：清掉上次渲染的内容，把首次进入页面的音标数据重新显示出来 */
const rootNode = document.getElementById('rootNode');
if (rootNode) {
    rootNode.addEventListener('click', e => {
        e.preventDefault();

        /* 选中态回到音标这一项 */
        document.querySelectorAll('.lv3, .lv2-leaf, .leaf-root').forEach(n => n.classList.remove('active'));
        rootNode.classList.add('active');

        /* 收起上次抽到的单词卡，并停掉正在朗读的语音 */
        if (wordCard) wordCard.classList.remove('show');
        hideAccuracy();                                      // 回到音标视图就收起正确率
        if ('speechSynthesis' in window) window.speechSynthesis.cancel();

        /* 把右1 恢复成首次进入时的样子：头部 + 音标卡 */
        const head = document.querySelector('.board-head');
        if (head) head.style.display = '';

        const host = document.getElementById('board');
        if (host) host.innerHTML = '';

        if (ipaData) {
            renderBoard(ipaData);
            requestAnimationFrame(syncVBar);
        } else {
            boot();                      // 首次数据还没回来（或加载失败），重新读一次
        }
    });
}

/* ===== 右1 自定义纵向滚动条 ===== */
const scroller = document.getElementById('boardScroller');
const vbar = document.getElementById('vbar');
const vthumb = document.getElementById('vthumb');
let railH = 0, thumbH = 0, dragging = null;

function syncVBar() {
    const max = scroller.scrollHeight - scroller.clientHeight;
    if (max <= 2) {
        vbar.classList.remove('show');
        return;
    }
    vbar.classList.add('show');
    railH = vbar.clientHeight;
    const ratio = scroller.clientHeight / scroller.scrollHeight;
    thumbH = Math.max(40, Math.round(railH * ratio));
    const top = (scroller.scrollTop / max) * (railH - thumbH);
    vthumb.style.height = thumbH + 'px';
    vthumb.style.transform = 'translateY(' + top + 'px)';
}

scroller.addEventListener('scroll', syncVBar, {passive: true});
window.addEventListener('resize', () => requestAnimationFrame(syncVBar));
if ('ResizeObserver' in window) new ResizeObserver(() => syncVBar()).observe(scroller);

/* 拖动滑块滚动 */
vthumb.addEventListener('pointerdown', e => {
    dragging = {y: e.clientY, scroll: scroller.scrollTop};
    vthumb.classList.add('dragging');
    vthumb.setPointerCapture(e.pointerId);
    e.preventDefault();
});
vthumb.addEventListener('pointermove', e => {
    if (!dragging) return;
    const max = scroller.scrollHeight - scroller.clientHeight;
    const movable = railH - thumbH;
    if (movable <= 0) return;
    scroller.scrollTop = dragging.scroll + (e.clientY - dragging.y) * (max / movable);
});

function endDrag() {
    dragging = null;
    vthumb.classList.remove('dragging');
}

vthumb.addEventListener('pointerup', endDrag);
vthumb.addEventListener('pointercancel', endDrag);

/* 兜底：脚本异常时不要留下空白右1，直接把原因显示出来 */
function reportCrash(msg) {
    const host = document.getElementById('board');
    if (!host || host.querySelector('.ipa-card') || host.querySelector('.board-error')) return;
    showError(msg);
}

window.addEventListener('error', e => reportCrash('脚本异常：' + (e.message || 'unknown')));
window.addEventListener('unhandledrejection', e => {
    const r = e.reason;
    reportCrash('未处理的 Promise 异常：' + (r && r.message ? r.message : String(r)));
});

boot();
