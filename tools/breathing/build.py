"""Собирает сеанс дыхания в один mp3: озвучка (блоки A–E) + ритм дыхания + задержки + музыка.

Запуск: python3 tools/breathing/build.py <папка с block-A..E.mp3> <музыка.mp3> <выход.mp3> [дыхание.mp3]
Файл дыхания — одна живая запись «вдох, пауза, выдох»; скрипт сам делит её на вдох и выдох.
"""
import os, subprocess, sys
import numpy as np

SR = 44100
voice_dir, music_path, out_path = sys.argv[1:4]
breath_path = sys.argv[4] if len(sys.argv) > 4 else None
heart_path = os.environ.get('HEART')   # сердцебиение на задержках дыхания (необязательно)
gong_path = os.environ.get('GONG')     # гонг в начале и в конце каждой задержки (необязательно)
water_path = os.environ.get('WATER')   # тихая вода на задержках дыхания (необязательно)
sword_path = os.environ.get('SWORD')   # звук меча в начале каждого раунда (необязательно)


def load(path, channels=1, af=None):
    raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', path] + (['-af', af] if af else []) + ['-f', 'f32le', '-ac', str(channels),
                          '-ar', str(SR), '-'], capture_output=True, check=True).stdout
    a = np.frombuffer(raw, dtype=np.float32).copy()
    return a.reshape(-1, channels) if channels > 1 else a


def split(a, thr_db=-40, min_gap=0.7, pad=0.08):
    """Режет запись на фразы по паузам (в тексте озвучки между фразами break 1.5s)."""
    hop = int(0.01 * SR)
    n = len(a) // hop
    rms = np.sqrt(np.mean(a[:n * hop].reshape(n, hop) ** 2, axis=1) + 1e-12)
    loud = 20 * np.log10(rms) > thr_db
    pieces, start, quiet = [], None, 0
    for i, l in enumerate(loud):
        if l:
            if start is None: start = i
            quiet = 0
        elif start is not None:
            quiet += 1
            if quiet * 0.01 >= min_gap:
                pieces.append((start, i - quiet + 1)); start = None; quiet = 0
    if start is not None: pieces.append((start, n))
    p = int(pad * SR)
    return [a[max(0, s * hop - p): min(len(a), e * hop + p)] for s, e in pieces]


NAMES = {
    'A': ['intro1', 'intro2', 'intro3', 'intro4', 'intro5'],
    'B': ['round1', 'round2', 'round3', 'in', 'out', 'wave', 'rhythm', 'nopause', 'more10', 'more5'],
    'C': ['last', 'hold30', 'hold60', 'hold90', 'relax', 'tingle', 'early', 'left30'],
    'D': ['c5', 'c4', 'c3', 'c2', 'c1', 'deep15', 'release'],
    'E': ['end1', 'end2', 'end3'],
}
V = {}
for block, names in NAMES.items():
    parts = split(load(f'{voice_dir}/block-{block}.mp3'))
    if len(parts) != len(names):
        sys.exit(f'Блок {block}: нашёл {len(parts)} фраз, а ждал {len(names)}')
    V.update(zip(names, parts))
dur = lambda k: len(V[k]) / SR

# Текст каждой фразы — для субтитров на экране (как в сценарии озвучки)
TEXT = {
    'intro1': 'Добро пожаловать на дыхательную практику. Она поможет снять напряжение, наполниться энергией и вернуть ясность мыслей.',
    'intro2': 'Выполняйте её только в безопасном месте — сидя или лёжа. Никогда не делайте практику за рулём, в воде или стоя.',
    'intro3': 'Если вы беременны, у вас эпилепсия или проблемы с сердцем и давлением — сначала посоветуйтесь с врачом.',
    'intro4': 'Во время практики может появиться покалывание в руках и лёгкое головокружение. Это нормально. Если станет некомфортно — просто дышите как обычно.',
    'intro5': 'Сядьте или лягте поудобнее. Закройте глаза. Отпустите мысли и сосредоточьтесь на дыхании.',
    'round1': 'Раунд первый.', 'round2': 'Раунд второй.', 'round3': 'Раунд третий.',
    'in': 'Вдох.', 'out': 'Выдох.',
    'wave': 'Глубоко — в живот, в грудь… и отпускаем. Как волна.',
    'rhythm': 'Ловите свой ритм.', 'nopause': 'Без пауз между вдохом и выдохом.',
    'more10': 'Ещё десять.', 'more5': 'Ещё пять.',
    'last': 'Последний глубокий вдох… и полный выдох. Задержите дыхание.',
    'hold30': 'Задержка — тридцать секунд.', 'hold60': 'Задержка — одна минута.', 'hold90': 'Задержка — полторы минуты.',
    'relax': 'Расслабьтесь. Слушайте, как бьётся ваше сердце.',
    'tingle': 'Покалывание и тепло в теле — это нормально. У вас всё получается.',
    'early': 'Если нужно вдохнуть раньше — вдохните. Это тоже правильно.',
    'left30': 'Осталось тридцать секунд.',
    'c5': 'Пять.', 'c4': 'Четыре.', 'c3': 'Три.', 'c2': 'Два.', 'c1': 'Один.',
    'deep15': 'Глубокий вдох… и задержите дыхание на пятнадцать секунд.',
    'release': 'И выдох. Отпускаем.',
    'end1': 'Практика завершена. Дышите спокойно, как обычно.',
    'end2': 'Пошевелите пальцами рук и ног. Не вставайте резко — побудьте в этом состоянии ещё немного.',
    'end3': 'Отличная работа. Пусть этот заряд останется с вами на весь день.',
}

events = []          # (секунда, фраза)
sfx = []             # (секунда, звук)
SWORD_LEAD = 1.4     # меч звучит, и через 1,4 с голос говорит «Раунд …»
breaths = []         # (начало вдоха, длина вдоха, длина выдоха)
holds = []           # (начало, конец) — тишина без ритма
phases = []          # для экрана: что сейчас происходит (вдох, выдох, задержка…)
rounds = []          # секунда, с которой начинается каждый раунд (для кнопок «назад/вперёд»)
ph = lambda kind, a, b, **kw: phases.append(dict(type=kind, t=round(a, 2), end=round(b, 2), **kw))
t = 4.0
for k in ['intro1', 'intro2', 'intro3', 'intro4', 'intro5']:
    events.append((t, k)); t += dur(k) + 2.0
t += 3.0
ph('intro', 0, t)

INHALE, EXHALE, N = 2.5, 2.0, 30   # темп: вдох 2,5 с, выдох 2 с
HOLD = [30, 60, 90]
# какая фраза звучит на каком вдохе; на остальных отмеченных — «Вдох»/«Выдох»
SAY = {6: 'wave', 11: 'rhythm', 16: 'nopause', 20: 'more10', 25: 'more5'}
CUES = set(range(0, 6)) | {8, 9, 13, 14, 18, 19, 22, 23, 26, 27, 28}
for r in range(3):
    r0 = t; rounds.append(round(max(0, t - 0.5), 2))
    if sword_path: sfx.append((t, 'sword')); t += SWORD_LEAD
    events.append((t, f'round{r + 1}')); t += dur(f'round{r + 1}') + 2.5
    ph('round', r0, t, round=r + 1)
    for i in range(N):
        if i == N - 1:
            events.append((t, 'last')); breaths.append((t, INHALE, EXHALE))
            t1 = t + max(dur('last'), INHALE + EXHALE) + 0.6
            ph('inhale', t, t + INHALE, round=r + 1, breath=i + 1, last=True)
            ph('exhale', t + INHALE, t1, round=r + 1, breath=i + 1, last=True)
            t = t1
            break
        breaths.append((t, INHALE, EXHALE))
        ph('inhale', t, t + INHALE, round=r + 1, breath=i + 1)
        ph('exhale', t + INHALE, t + INHALE + EXHALE, round=r + 1, breath=i + 1)
        if i in SAY: events.append((t, SAY[i]))
        elif i in CUES:
            events.append((t, 'in')); events.append((t + INHALE, 'out'))
        t += INHALE + EXHALE
    h0, h = t, HOLD[r]
    if gong_path: sfx.append((h0, 'gong'))
    events.append((h0 + (1.2 if gong_path else 0), f'hold{h}'))
    events.append((h0 + 7, 'relax'))
    if h >= 60: events.append((h0 + 20, 'tingle'))
    if h >= 90: events.append((h0 + 40, 'early'))
    if h >= 60: events.append((h0 + h - 30, 'left30'))
    for j, c in enumerate(['c5', 'c4', 'c3', 'c2', 'c1']):
        events.append((h0 + h - 7.5 + j * 1.5, c))   # отсчёт по полторы секунды
    t = h0 + h
    holds.append((h0, t))
    ph('hold', h0, t, round=r + 1, hold=h)
    if gong_path: sfx.append((t, 'gong'))
    t += 0.8
    rt = t
    events.append((t, 'deep15')); t += dur('deep15') + 15
    ph('recover', rt, t, round=r + 1, hold=15, holdFrom=round(rt + dur('deep15'), 2))
    events.append((t, 'release')); rs = t; t += dur('release') + 6
    ph('rest', rs, t, round=r + 1)
t += 1
t_fin = t
for k in ['end1', 'end2', 'end3']:
    events.append((t, k)); t += dur(k) + 2.2
ph('finish', t_fin, t + 12)
total = t + 12

# --- сборка ---
L = int(total * SR)
voice = np.zeros(L, np.float32)
for at, k in events:
    s = int(at * SR); voice[s:s + len(V[k])] += V[k]
def rms_db_quick(x): return 10 * np.log10(np.mean(x ** 2) + 1e-12)
# звуки-эффекты: громкость по пику −8 дБ, чтобы были заметны, но не громче голоса
fx = np.zeros(L, np.float32)
FX = {}
if sword_path:
    w = load(sword_path); w = w[np.argmax(np.abs(w) > 0.003):]   # убираем тишину в начале
    FX['sword'] = w * (10 ** (-8 / 20) / (np.max(np.abs(w)) + 1e-9))
HEART_DB = -22
if heart_path:
    hb = load(heart_path)
    hb = hb[:int(round(len(hb) / SR)) * SR]                # ровно целое число секунд (60 ударов в минуту) — склейка без сбоя
    # Удары почти целиком ниже 150 Гц — телефонный динамик такое не воспроизводит.
    # Добавляем «призвуки» (лёгкое насыщение) в полосе 120–900 Гц, чтобы сердце было слышно и без наушников.
    sat = np.tanh(6 * hb / (np.max(np.abs(hb)) + 1e-9))
    sp = np.fft.rfft(sat); fq = np.fft.rfftfreq(len(sat), 1 / SR)
    sp *= ((fq > 120) & (fq < 900)) * 1.0
    harm = np.fft.irfft(sp, len(sat))
    harm *= np.sqrt(np.mean(hb ** 2) / (np.mean(harm ** 2) + 1e-12)) * float(os.environ.get("HEART_HARM", "0"))   # 0 = без призвуков: с ними звучит искусственно
    hb = hb + harm
    for h0, h1 in holds:
        n = int((h1 - h0) * SR)
        x = np.tile(hb, n // len(hb) + 1)[:n].copy()
        k1, k2 = int(4 * SR), int(3 * SR)                  # плавно появляется и уходит
        x[:k1] *= np.linspace(0, 1, k1); x[-k2:] *= np.linspace(1, 0, k2)
        x *= 10 ** ((HEART_DB - rms_db_quick(hb)) / 20)
        s0 = int(h0 * SR); fx[s0:s0 + n] += x
if gong_path:
    g = load(gong_path); g = g[np.argmax(np.abs(g) > 0.003):]
    FX['gong'] = g * (10 ** (-14 / 20) / (np.max(np.abs(g)) + 1e-9))
WATER_DB = -43   # по просьбе: на 10 дБ тише первого варианта
if water_path:
    wv = load(water_path)
    xf = int(3 * SR); pos = 0                              # если задержка длиннее записи — склеиваем по кругу с перекрытием 3 с
    for h0, h1 in holds:
        n = int((h1 - h0) * SR) + int(2 * SR)               # вода звучит чуть дольше задержки и затихает
        out = np.zeros(0, np.float32)
        while len(out) < n:
            chunk = wv[pos:]; pos = 0
            if len(out):
                w = np.linspace(0, 1, xf)
                chunk = chunk.copy(); chunk[:xf] = out[-xf:] * (1 - w) + chunk[:xf] * w
                out = np.concatenate([out[:-xf], chunk])
            else:
                out = chunk.copy()
        out = out[:n]; pos = 0
        k1 = int(4 * SR); out[:k1] *= np.linspace(0, 1, k1); out[-k1:] *= np.linspace(1, 0, k1)
        out *= 10 ** ((WATER_DB - rms_db_quick(wv)) / 20)
        s0 = int(h0 * SR); seg = out[:L - s0]; fx[s0:s0 + len(seg)] += seg
for at, k in sfx:
    s0 = int(at * SR); seg = FX[k][:L - s0]; fx[s0:s0 + len(seg)] += seg

# Громкость как в приложении (audio/levels.js): речь без пауз −21 дБ,
# музыка −24 дБ и ещё на 12 дБ тише (MUSIC_VOLUME_DB в app.js).
def rms_db(x, gate_db=-45):
    hop = int(0.05 * SR); n = len(x) // hop
    fr = x[:n * hop].reshape(n, -1) if x.ndim == 1 else x[:n * hop].mean(axis=1).reshape(n, -1)
    r = np.sqrt(np.mean(fr ** 2, axis=1) + 1e-12)
    r = r[20 * np.log10(r) > gate_db]
    return 10 * np.log10(np.mean(r ** 2) + 1e-12)
db = lambda d: 10 ** (d / 20)
VOICE_DB, MUSIC_DB, BREATH_DB = -21, -24 - 12, -27
voice *= db(VOICE_DB - rms_db(voice))

# Звук дыхания: «воздух» — шум, пропущенный через подвижный фильтр.
# Вдох — светлее и с нарастанием (как втягивание воздуха носом/ртом), выдох — ниже и мягче («хааа»).
rng = np.random.default_rng(1)
breath = np.zeros(L, np.float32)
FR, HOP = 2048, 512
win = np.hanning(FR)
f = np.fft.rfftfreq(FR, 1 / SR)
def shaped_noise(n, centers, widths):
    """Шум с плавно меняющимся спектром: centers/widths — значения на каждый кадр."""
    out = np.zeros(n + FR)
    frames = (n + HOP - 1) // HOP
    for i in range(frames):
        c = centers[min(i, len(centers) - 1)]; w = widths[min(i, len(widths) - 1)]
        spec = np.fft.rfft(rng.standard_normal(FR) * win)
        mask = np.exp(-0.5 * ((np.log(f + 1) - np.log(c)) / w) ** 2)
        mask *= 1 - np.exp(-(f / 150) ** 2)              # убираем гул
        out[i * HOP:i * HOP + FR] += np.fft.irfft(spec * mask, FR) * win
    return out[:n]
USE_BREATH = os.environ.get('BREATH') == '1'   # свой синтез дыхания выключен: ждём живую запись
for at, ti, te in (breaths if USE_BREATH else []):
    ni, ne = int(ti * SR), int(te * SR)
    fi = ni // HOP + 1; fe = ne // HOP + 1
    inh = shaped_noise(ni, np.linspace(900, 2200, fi), np.full(fi, 0.55))
    exh = shaped_noise(ne, np.linspace(1300, 600, fe), np.full(fe, 0.6))
    x = np.arange(ni) / ni
    inh *= np.sin(np.pi * np.minimum(1, x * 1.15)) ** 1.2 * (0.6 + 0.4 * x)   # нарастает, к концу вдоха стихает
    y = np.arange(ne) / ne
    exh *= np.sin(np.pi * np.minimum(1, y * 1.05 + 0.02)) ** 0.8 * (1 - 0.5 * y)
    seg = np.concatenate([inh, exh])
    s0 = int(at * SR); seg = seg[:L - s0]
    breath[s0:s0 + len(seg)] += seg.astype(np.float32)
if breath_path:
    # живая запись: режем на вдох и выдох по паузе между ними
    raw = load(breath_path)
    hop = int(0.01 * SR); n = len(raw) // hop
    lv = 20 * np.log10(np.sqrt(np.mean(raw[:n * hop].reshape(n, hop) ** 2, axis=1)) + 1e-9)
    on = np.where(lv > -42)[0]
    gaps = np.where(np.diff(on) > 15)[0]                   # пауза между вдохом и выдохом (> 0,15 с)
    if not len(gaps): sys.exit('В файле дыхания не нашёл паузу между вдохом и выдохом')
    exh_on = on[gaps[-1] + 1]                              # где начинается выдох (после последней паузы)
    tail = np.where(lv > -60)[0]
    start, end = max(0, tail[0] - 3), tail[-1] + 1          # хвост выдоха затухает долго — не обрезаем
    unit = raw[start * hop:end * hop].copy()               # вдох + естественная пауза + выдох, без разрезов
    k = int(0.02 * SR); unit[:k] *= np.linspace(0, 1, k); unit[-k:] *= np.linspace(1, 0, k)
    exh_off = (exh_on - start) * hop / SR
    print(f'Дыхание: вдох+пауза {exh_off:.2f} с, выдох {(end - exh_on) * hop / SR:.2f} с')
    # запись ставим так, чтобы её выдох начинался ровно в момент «Выдох» в сеансе
    for at, ti, te in breaths:
        g = db(rng.uniform(-1.5, 1.5))                    # чуть разная громкость — звучит живее
        s0 = int((at + ti - exh_off) * SR); seg = unit[:L - s0] * g
        breath[s0:s0 + len(seg)] += seg
if np.any(breath): breath *= db(BREATH_DB - rms_db(breath))

m = load(music_path, 2)
m = m * db(MUSIC_DB - rms_db(m))
fade = int(4 * SR); reps = []
need = L + fade
mus = m.copy()
while len(mus) < need:                                   # повтор трека с плавной склейкой 4 с
    a, b = mus[-fade:], m[:fade]
    w = np.linspace(0, 1, fade)[:, None]
    mus = np.concatenate([mus[:-fade], a * (1 - w) + b * w, m[fade:]])
mus = mus[:L]
gain = np.full(L, 1.0, np.float32)
for h0, h1 in holds:                                      # на задержках музыка чуть тише
    s, e = int(h0 * SR), int(h1 * SR); gain[s:e] = 1.0   # на задержках музыка не тише: голос молчит, тишина пугает
k = int(3 * SR); c = np.concatenate([[0], np.cumsum(np.pad(gain.astype(np.float64), (k // 2, k - k // 2), mode='edge'))])
gain = ((c[k:] - c[:-k]) / k)[:L].astype(np.float32)   # плавные переходы громкости
env = np.ones(L, np.float32)
env[:int(4 * SR)] = np.linspace(0, 1, int(4 * SR))
env[-int(10 * SR):] = np.linspace(1, 0, int(10 * SR))
mix = mus * (gain * env)[:, None] + (voice + breath + fx)[:, None]
peak = np.max(np.abs(mix))
if peak > 0.95: mix *= 0.95 / peak; print(f'Внимание: пик {peak:.2f}, всё приглушено')

subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ar', str(SR), '-ac', '2', '-i', '-',
                '-c:a', 'libmp3lame', '-b:a', '128k', out_path], input=mix.astype(np.float32).tobytes(), check=True)
print(f'Готово: {out_path}, длина {int(total // 60)}:{int(total % 60):02d}')
for at, k in events:
    if k not in ('in', 'out'): print(f'{int(at // 60)}:{at % 60:05.2f}  {k}')

# Расписание для экрана дыхания: тот же файл, что и звук, чтобы картинка шла точно в такт голосу
tl_path = os.environ.get('TIMELINE')
if tl_path:
    import json
    import re
    # Субтитры: длинную фразу делим на предложения, время делим по числу букв.
    # «Вдох»/«Выдох» не показываем — они и так крупно написаны под солнцем.
    subs = []
    for at, k in sorted(events):
        if k in ('in', 'out'): continue
        a = V[k]; hop = int(0.01 * SR)
        loud = np.nonzero(np.sqrt(np.mean(a[:len(a) // hop * hop].reshape(-1, hop) ** 2, axis=1)) > 0.01)[0]
        s0 = at + (loud[0] * 0.01 if len(loud) else 0); s1 = at + ((loud[-1] + 1) * 0.01 if len(loud) else dur(k))
        parts = re.split(r'(?<=[.!?])\s+(?=[А-ЯЁ])', TEXT[k])
        merged = []
        for p in parts:   # короткое «Это нормально.» не показываем отдельно на полсекунды
            if merged and (len(p) < 16 or len(merged[-1]) < 16): merged[-1] += ' ' + p
            else: merged.append(p)
        n = sum(len(p) for p in merged); c = 0
        for p in merged:
            a0 = s0 + (s1 - s0) * c / n; c += len(p)
            subs.append(dict(t=round(a0, 2), end=round(s0 + (s1 - s0) * c / n, 2), text=p))
    data = dict(total=round(total, 2), rounds=rounds, holds=HOLD, breaths=N, phases=phases, subs=subs)
    with open(tl_path, 'w', encoding='utf-8') as f:
        f.write('// Создано tools/breathing/build.py — не редактировать руками.\n'
                '// Что происходит в каждую секунду сеанса audio/breath/session.mp3 (для экрана «Дыхание»).\n')
        f.write('window.BREATH_TIMELINE = ' + json.dumps(data, ensure_ascii=False, separators=(',', ':')) + ';\n')
    print('Расписание:', tl_path, len(phases), 'фаз')
