/* Guerra HQ — the internal assistant. Runs entirely inside the page: rules and word lists for Portuguese and English,
 * no model, no network, no Claude. It reads only the text it is given, quotes it rather than rewriting it, and never
 * invents a date: a date is used only when the text names one. Translation uses the browser's own on-device translator
 * when the browser has one; there is no other way to translate faithfully without a service. */
(() => {
  const U = HQ.util;
  const B = (HQ.brain = {});
  const fold = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  const words = (s) => fold(s).match(/[a-z0-9]+/g) || [];
  const cap = (s) => (s ? s.charAt(0).toUpperCase() + s.slice(1) : s);
  const iso = (d) => U.dstr(d);
  const at = (base, n) => { const d = new Date(base + 'T12:00:00'); d.setDate(d.getDate() + n); return d; };

  /* ---------- language ---------- */
  const PT = new Set('a o os as de da do das dos que e para com nao uma um em no na nos nas por mais como mas ao se sua seu ate preciso tenho fazer amanha hoje semana voce essa esse isso sobre tambem ja'.split(' '));
  const EN = new Set('the a an of to and for with not in on at is are be this that it my your i need have do tomorrow today week you about also by from will should please'.split(' '));
  B.lang = (text) => { let p = 0, e = 0; for (const w of words(text)) { if (PT.has(w)) p++; if (EN.has(w)) e++; } if (/[ãõçáéíóúâêô]/i.test(text)) p += 2; return p >= e ? 'pt' : 'en'; };

  /* ---------- dates and times ---------- */
  const WD = [['domingo', 'sunday', 'sun', 'dom'], ['segunda', 'monday', 'mon', 'seg'], ['terca', 'tuesday', 'tue', 'ter'], ['quarta', 'wednesday', 'wed', 'qua'], ['quinta', 'thursday', 'thu', 'qui'], ['sexta', 'friday', 'fri', 'sex'], ['sabado', 'saturday', 'sat', 'sab']];
  const MO = [['janeiro', 'january', 'jan'], ['fevereiro', 'february', 'fev', 'feb'], ['marco', 'march', 'mar'], ['abril', 'april', 'abr', 'apr'], ['maio', 'may', 'mai'], ['junho', 'june', 'jun'], ['julho', 'july', 'jul'], ['agosto', 'august', 'ago', 'aug'], ['setembro', 'september', 'set', 'sep', 'sept'], ['outubro', 'october', 'out', 'oct'], ['novembro', 'november', 'nov'], ['dezembro', 'december', 'dez', 'dec']];
  const wdIdx = (w) => WD.findIndex((x) => x.includes(w));
  const moIdx = (w) => MO.findIndex((x) => x.includes(w));
  const ymd = (y, m, d) => { const x = new Date(y, m, d, 12); return x.getMonth() === m && x.getDate() === d ? x : null; };
  /* the first date the text names, relative to today; null when it names none */
  B.date = (text, today = U.today()) => {
    const t = ' ' + fold(text).replace(/[,;()]/g, ' ').replace(/[.!?:](?=\s|$)/g, ' ').replace(/\s+/g, ' ') + ' ';
    const T = new Date(today + 'T12:00:00'), Y = T.getFullYear();
    const future = (m, d, y) => { let x = ymd(y == null ? Y : y, m, d); if (x && y == null && iso(x) < today) x = ymd(Y + 1, m, d); return x ? iso(x) : null; };
    let m;
    if ((m = t.match(/\b(\d{4})-(\d{2})-(\d{2})\b/))) { const x = ymd(+m[1], +m[2] - 1, +m[3]); if (x) return iso(x); }
    if ((m = t.match(/\b(\d{1,2})\/(\d{1,2})(?:\/(\d{2,4}))?\b/))) { const y = m[3] ? (m[3].length === 2 ? 2000 + +m[3] : +m[3]) : null; const r = future(+m[2] - 1, +m[1], y); if (r) return r; }
    if ((m = t.match(/\b(\d{1,2})(?:o|º)? de ([a-z]+)(?: de (\d{4}))?/)) && moIdx(m[2]) >= 0) { const r = future(moIdx(m[2]), +m[1], m[3] ? +m[3] : null); if (r) return r; }
    if ((m = t.match(/\b([a-z]+) (\d{1,2})(?:st|nd|rd|th)?\b(?:,? (\d{4}))?/)) && moIdx(m[1]) >= 0 && m[1].length > 2) { const r = future(moIdx(m[1]), +m[2], m[3] ? +m[3] : null); if (r) return r; }
    if (/ depois de amanha | day after tomorrow /.test(t)) return iso(at(today, 2));
    if (/ (amanha|tomorrow) /.test(t)) return iso(at(today, 1));
    if (/ (hoje|today|tonight|hoje a noite|agora|asap|urgente) /.test(t)) return today;
    if ((m = t.match(/ (?:em|daqui a|in) (\d{1,3}) (dias?|days?|semanas?|weeks?) /))) return iso(at(today, +m[1] * (/^s|^w/.test(m[2]) ? 7 : 1)));
    if (/ (semana que vem|proxima semana|next week) /.test(t)) return iso(at(today, ((8 - T.getDay()) % 7) || 7));
    if (/ (fim de semana|this weekend|weekend) /.test(t)) return iso(at(today, (6 - T.getDay() + 7) % 7));
    if (/ (fim do mes|end of (the )?month) /.test(t)) return iso(new Date(Y, T.getMonth() + 1, 0, 12));
    if ((m = t.match(/ (?:dia) (\d{1,2}) /))) { let x = ymd(Y, T.getMonth(), +m[1]); if (x && iso(x) < today) { const n = new Date(Y, T.getMonth() + 1, 1, 12); x = ymd(n.getFullYear(), n.getMonth(), +m[1]); } if (x) return iso(x); }
    for (const w of t.split(/\s+/)) { const i = wdIdx(w.replace(/-feira$/, '')); if (i >= 0 && w.length > 3) return iso(at(today, (i - T.getDay() + 7) % 7 || 7)); }
    return null;
  };
  B.time = (text) => {
    const t = fold(text); let m;
    if ((m = t.match(/\b([01]?\d|2[0-3]):([0-5]\d)\b/))) return m[1].padStart(2, '0') + ':' + m[2];
    if ((m = t.match(/\b([01]?\d|2[0-3])h([0-5]\d)?\b/))) return m[1].padStart(2, '0') + ':' + (m[2] || '00');
    if ((m = t.match(/\b(1[0-2]|0?\d)(?::([0-5]\d))? ?(am|pm)\b/))) { let h = +m[1] % 12; if (m[3] === 'pm') h += 12; return String(h).padStart(2, '0') + ':' + (m[2] || '00'); }
    return null;
  };
  B.minutes = (text) => {
    const t = fold(text); let m;
    if ((m = t.match(/\b(\d{1,3}) ?(min|mins|minutos?|minutes?)\b/))) return +m[1];
    if ((m = t.match(/\b(\d{1,2}(?:[.,]5)?) ?(h|horas?|hours?)\b/)) && !/\d:\d/.test(t)) return Math.round(parseFloat(m[1].replace(',', '.')) * 60);
    return null;
  };

  /* ---------- steps from a thought ---------- */
  const LEAD = /^(?:(?:eu|i|we|nos)\s+)?(?:(?:ainda\s+)?(?:preciso|precisamos|tenho que|tenho de|temos que|devo|devemos|quero|queria|vou|vamos|gostaria de|need to|have to|has to|must|should|want to|got to|gotta|i'll|will|lembrar de|remember to|nao esquecer de|don't forget to)\s+)+(?:de\s+)?/i;
  const ENV = new Set('call email write send review read prepare finish start book buy pay check fix update draft submit plan meet ask reply schedule confirm print study organize clean finalize create make clean talk follow find order sign revise outline grade record publish register cancel renew apply'.split(' '));
  const isVerbPT = (w) => /^[a-z]{3,}(ar|er|ir|or)$/.test(w) && !/^(lugar|mulher|par|mar|bar|dor|cor|amor|melhor|maior|menor|pior|valor|professor|autor|leitor|setor|favor|for|por|super|lazer|poder|qualquer)$/.test(w);
  const startsWithVerb = (s) => { const w = words(s.replace(LEAD, ''))[0] || ''; return ENV.has(w) || isVerbPT(w); };
  const stripDates = (s) => s.replace(/[\s.;,!]+$/, '').replace(/\s+\d{1,3}\s?(?:min|mins|minutos?|minutes?|h|horas?|hours?)\b\.?$/i, '').replace(/[\s.;,!]+$/, '').replace(/\s+(?:at[eé]|by|on|até|para|no dia|na|no|de|da|do|this|next|until)?\s*(?:hoje|amanh[ãa]|today|tomorrow|(?:pr[oó]xima\s+)?(?:segunda|ter[cç]a|quarta|quinta|sexta|s[aá]bado|domingo)(?:-feira)?(?:\s+que\s+vem)?|monday|tuesday|wednesday|thursday|friday|saturday|sunday|\d{1,2}\/\d{1,2}(?:\/\d{2,4})?)\b\.?$/i, '').trim();
  const POLITE = /^(?:por favor|favor|please|kindly|gentileza)[,:]?\s+/i;
  const tidy = (s) => cap(stripDates(String(s).replace(POLITE, '').replace(LEAD, '').replace(/^[\s\-–•*\d.)]+/, '').replace(/[\s.;,!]+$/, '').trim())).slice(0, 160);
  B.clauses = (text) => {
    const out = [];
    for (const line of String(text).split(/\n+|(?<=[.!?;])\s+/)) {
      if (!line.trim()) continue;
      // split on "e / and / then / depois / também" when what follows starts with an action
      const parts = line.split(/(,?\s+(?:e depois|e também|e tambem|and then|depois|then|also|e|and)\s+|,\s+)/i);
      let cur = parts[0];
      for (let i = 1; i < parts.length; i += 2) { if (startsWithVerb(parts[i + 1])) { out.push(cur); cur = parts[i + 1]; } else cur += parts[i] + parts[i + 1]; }
      out.push(cur);
    }
    return out.map((s) => s.trim()).filter((s) => words(s).length >= 2);
  };
  const EST = [[/\b(ligar|call|telefonar|whatsapp|mensagem|message|text)\b/, 10], [/\b(e-?mail|responder|reply|enviar|send|confirmar|confirm|agendar|schedule|marcar|book|pagar|pay)\b/, 15], [/\b(ler|read|revisar|review|corrigir|grade|preparar|prepare)\b/, 60], [/\b(escrever|write|redigir|draft|estudar|study|artigo|paper|capitulo|chapter|slides?)\b/, 90], [/\b(reuniao|meeting|aula|class|banca)\b/, 60]];
  B.breakdown = (thought, today = U.today()) => {
    const lang = B.lang(thought); const pt = lang === 'pt';
    const all = B.clauses(thought);
    let acts = all.filter((c) => LEAD.test(c.trim()) || startsWithVerb(c));
    if (!acts.length) acts = all;
    const steps = acts.slice(0, 8).map((c) => {
      const f = fold(c); const est = EST.find(([re]) => re.test(f));
      return { title: tidy(c), dueDate: B.date(c, today), minutes: B.minutes(c) || (est ? est[1] : null), from: c.trim() };
    }).filter((s) => s.title);
    const dated = steps.filter((s) => s.dueDate).length;
    const summary = steps.length ? (pt ? `Encontrei ${steps.length} ${steps.length === 1 ? 'ação' : 'ações'} no que você escreveu${dated ? `, ${dated} com data` : ''}.` : `I found ${steps.length} action${steps.length === 1 ? '' : 's'} in what you wrote${dated ? `, ${dated} with a date` : ''}.`)
      : (pt ? 'Não encontrei uma ação clara. Tente escrever cada coisa a fazer começando com um verbo.' : 'I could not find a clear action. Try starting each thing to do with a verb.');
    const question = !steps.length ? null : steps.length > 2 ? (pt ? 'Qual destas você faria primeiro, se só pudesse fazer uma hoje?' : 'Which one would you do first if you could only do one today?')
      : !dated ? (pt ? 'Até quando isso precisa estar pronto?' : 'When does this need to be done?') : (pt ? 'Alguém precisa ser avisado sobre isso?' : 'Does anyone need to hear about this?');
    return { summary, steps, question, lang };
  };

  /* ---------- sorting a Brain Dump item ---------- */
  const RULES = [
    ['archive', /^(ok|feito|done|resolvido|ja resolvido|cancelado|cancelled|nao precisa|no need)\b/, 'Says it is already dealt with'],
    ['waiting', /\b(aguardando|esperando|esperar (o|a|pela|pelo|resposta)|waiting (for|on)|pending from|depende de|cobrar|follow up with)\b/, 'Waiting on someone else'],
    ['journal', /\b(me sinto|me senti|estou (cansado|cansada|feliz|triste|ansioso|ansiosa)|i feel|i felt|grato|grata|grateful|hoje foi|today was|reflexao|reflection)\b/, 'A personal reflection'],
    ['idea', /^(ideia|idea|e se|what if|talvez|maybe|someday|algum dia)\b|\b(ideia|idea|seria legal|would be nice|poderia|could be cool)\b/, 'An idea to explore later'],
    ['reference', /(https?:\/\/|\bdoi\b|\bisbn\b|\bref(erencia|erence)?\b|\bsenha do wifi\b|\bcontato\b|\bcontact\b|\bendereco\b|\baddress\b|\bcitacao\b|\bquote\b)/, 'Information to keep'],
    ['project', /\b(projeto|project|organizar (o|a) (evento|curso|congresso)|planejar|plan the|lancar|launch|criar (um|uma) (curso|site|livro)|build a)\b/, 'An outcome with several steps'],
  ];
  const TAGWORDS = { banca: 'banca', tcc: 'tcc', artigo: 'artigo', paper: 'paper', aula: 'aula', class: 'aula', reuniao: 'reuniao', meeting: 'meeting', orientando: 'orientacao', orientacao: 'orientacao', congresso: 'congresso', conference: 'conference', disciplina: 'disciplina', prova: 'prova', exam: 'exam', saude: 'saude', medico: 'saude', dentista: 'saude', doctor: 'saude', dinheiro: 'financas', pagar: 'financas', banco: 'financas', casa: 'casa', home: 'casa', familia: 'familia', family: 'familia' };
  B.sort = (r, known = []) => {
    const text = [r.title, r.body].filter(Boolean).join(' — '); const f = fold(text).trim(); const lang = B.lang(text); const pt = lang === 'pt';
    let kind = null, reason = '';
    for (const [k, re, why] of RULES) if (re.test(f)) { kind = k; reason = why; break; }
    const acts = B.clauses(text).filter((c) => LEAD.test(c.trim()) || startsWithVerb(c));
    if (!kind && acts.length >= 3) { kind = 'project'; reason = 'Has several actions in it'; }
    if (!kind && (acts.length || LEAD.test(f) || B.date(text))) { kind = 'task'; reason = 'Starts with an action or names a date'; }
    if (!kind) { kind = words(text).length > 25 ? 'note' : 'idea'; reason = kind === 'note' ? 'Longer text to keep' : 'No action found, kept as an idea'; }
    const knownF = new Map(known.map((t) => [fold(t), t]));
    const tags = [...new Set([...(text.match(/#[\p{L}\d_-]+/gu) || []).map((t) => t.slice(1).toLowerCase()), ...words(text).map((w) => TAGWORDS[w] || (knownF.has(w) ? knownF.get(w) : null)).filter(Boolean)])].slice(0, 3);
    let title = String(r.title || r.body || '').split('\n')[0].replace(/^(ideia|idea|todo|tarefa|task|nota|note|ref)\s*:\s*/i, '').replace(/#[\p{L}\d_-]+/gu, '').trim();
    if (kind === 'task') title = tidy(title) || title;
    title = (/^https?:/i.test(title) ? title : cap(title)).slice(0, 120);
    const priority = /\b(urgente|urgent|asap|!!|imediato|immediately|critico|critical)\b|!!/.test(f) ? 'high' : /\b(importante|important|prioridade|priority)\b/.test(f) ? 'medium' : 'none';
    return { id: r.id, kind, title, tags, dueDate: kind === 'task' ? B.date(text) : null, priority, reason: pt ? ({ 'Says it is already dealt with': 'Diz que já foi resolvido', 'Waiting on someone else': 'Depende de outra pessoa', 'A personal reflection': 'Uma reflexão pessoal', 'An idea to explore later': 'Uma ideia para explorar depois', 'Information to keep': 'Informação para guardar', 'An outcome with several steps': 'Um resultado com várias etapas', 'Has several actions in it': 'Tem várias ações', 'Starts with an action or names a date': 'Começa com uma ação ou cita uma data', 'Longer text to keep': 'Texto mais longo para guardar', 'No action found, kept as an idea': 'Sem ação clara, fica como ideia' }[reason] || reason) : reason };
  };

  /* ---------- an e-mail thread: quote, don't paraphrase ---------- */
  const ASK = /\b(por favor|favor|poderia|pode(m)? (me )?(enviar|confirmar|responder|mandar)|preciso que|solicito|gentileza|aguardo|please|could you|can you|would you|kindly|let me know|confirm|confirmar|enviar|send|deadline|prazo|ate (o dia|amanha|hoje|segunda|terca|quarta|quinta|sexta))\b/;
  const EVENT = /\b(reuniao|meeting|banca|defesa|defense|aula|class|call|chamada|entrevista|interview|apresentacao|presentation|evento|event|seminario|seminar|prazo|deadline|entrega)\b/;
  const sentences = (s) => String(s || '').replace(/\r/g, '').split(/\n{2,}|(?<=[.!?])\s+|\n(?=[-•*])/).map((x) => x.replace(/\s+/g, ' ').trim()).filter((x) => words(x).length >= 3 && !/^(>|on .* wrote:|em .* escreveu:|enviado do meu|sent from my)/i.test(x));
  B.mail = (thread, today = U.today()) => {
    const msgs = (thread.messages || []).filter(Boolean); const last = msgs[msgs.length - 1] || {};
    const body = sentences(last.plaintextBody || last.snippet || '').filter((x) => !/^(oi|ola|olá|prezad[oa]s?|caro|cara|hi|hello|dear|att|atenciosamente|abs|abraços?|best|regards|obrigad[oa])\b/i.test(x)).slice(0, 40);
    const summary = body.slice(0, 2).join(' ') || String(last.snippet || '');
    const actions = body.filter((x) => ASK.test(fold(x))).slice(0, 5).map((x) => ({ title: U.clip(tidy(x), 140), dueDate: B.date(x, today) }));
    const dates = body.filter((x) => EVENT.test(fold(x)) && B.date(x, today)).slice(0, 5).map((x) => ({ what: U.clip(tidy(x), 80), date: B.date(x, today), time: B.time(x) }));
    return { summary: U.clip(summary, 600), actions, dates, quoted: true };
  };

  /* ---------- a longer text: its own most central sentences, quoted in order ---------- */
  B.summary = (text) => {
    const ss = sentences(text); if (ss.length <= 3) return { summary: ss.join(' ') || U.clip(text, 400), points: [], quoted: true };
    const freq = new Map(); for (const w of words(text)) if (w.length > 3 && !PT.has(w) && !EN.has(w)) freq.set(w, (freq.get(w) || 0) + 1);
    const score = (x, i) => { const ws = words(x).filter((w) => freq.has(w)); return ws.reduce((n, w) => n + freq.get(w), 0) / Math.sqrt(ws.length || 1) + (i === 0 ? 1.5 : 0); };
    const top = ss.map((x, i) => ({ x, i, s: score(x, i) })).sort((a, b) => b.s - a.s).slice(0, ss.length > 12 ? 5 : 3).sort((a, b) => a.i - b.i);
    return { summary: U.clip(top.map((t) => t.x).join(' '), 1500), points: [], quoted: true };
  };

  /* ---------- a place on the priority board, with the reasons spelled out ---------- */
  /* Urgency is not simply the deadline, and importance is not simply size: each clue moves the point a little from the centre and says so. */
  B.priority = (t, c = {}, today = U.today()) => {
    const f = fold([t.title, t.body, t.notes].filter(Boolean).join(' ')); let u = 50, i = 50; const why = [];
    const push = (du, di, text) => { u += du; i += di; why.push(text); };
    if (t.dueDate) { const d = U.diffDays(today, t.dueDate); if (d < 0) push(25, 0, 'its date has passed'); else if (d <= 2) push(28, 0, `it is due ${d === 0 ? 'today' : d === 1 ? 'tomorrow' : 'in 2 days'}`); else if (d <= 7) push(15, 0, 'it is due within a week'); else if (d > 30) push(-20, 0, 'its deadline is more than a month away'); }
    else push(-10, 0, 'it has no deadline');
    if (/\b(urgente|urgent|asap|imediato|immediately|hoje sem falta)\b/.test(f)) push(20, 0, 'you wrote that it is urgent');
    if (c.blocks) push(12, 8, `${U.plural(c.blocks, 'other task')} cannot start before it`);
    if (c.waiting) push(-10, 0, 'it is waiting on someone else');
    if (c.objective) push(0, 22, `it serves your objective “${U.clip(c.objective, 60)}”`); else push(0, -8, 'it is not linked to an objective');
    if (/\b(importante|important|essencial|essential|fundamental|critico|critical)\b/.test(f)) push(0, 18, 'you wrote that it is important');
    const p = { urgent: [15, 10], high: [5, 18], medium: [0, 5], low: [0, -18] }[t.priority]; if (p) push(p[0], p[1], `you gave it ${t.priority} priority`);
    const cl = (n) => Math.max(3, Math.min(97, n)); return { urgency: cl(u), importance: cl(i), reasons: why.map(cap) };
  };
  /* The objective whose own words appear in the task; none when nothing really matches. */
  B.objective = (t, list) => {
    const stem = (w) => w.slice(0, 6); const skip = (w) => w.length < 4 || PT.has(w) || EN.has(w); const mine = new Set(words([t.title, t.body, ...(t.tags || [])].join(' ')).filter((w) => !skip(w)).map(stem));
    const best = list.map((o) => ({ o, hit: [...new Set(words(o.title).filter((w) => !skip(w) && mine.has(stem(w))))], more: words(o.why).filter((w) => !skip(w) && mine.has(stem(w))).length })).map((x) => ({ ...x, n: x.hit.length * 2 + Math.min(2, x.more) })).sort((a, b) => b.n - a.n)[0];
    return best && best.n >= 2 ? { id: best.o.id, reason: best.hit.length ? `Both mention ${best.hit.slice(0, 3).map((w) => `“${w}”`).join(', ')}.` : 'Its description uses the same words.' } : { id: '', reason: 'No objective shares its words.' };
  };
  /* Appointments of one day that overlap in time. */
  B.clashes = (events) => {
    const xs = events.filter((e) => !e.allDay && e.start).map((e) => ({ e, a: e.start, b: e.end || e.start })).sort((x, y) => (x.a < y.a ? -1 : 1)); const out = [];
    for (let i = 0; i < xs.length; i++) for (let j = i + 1; j < xs.length; j++) if (xs[j].a < xs[i].b || xs[j].a === xs[i].a) out.push([xs[i].e, xs[j].e]);
    return out;
  };

  /* ---------- translation: the browser's own on-device translator, when it has one ---------- */
  B.CODES = { 'Portuguese (Brazil)': 'pt', English: 'en', Spanish: 'es', French: 'fr', Italian: 'it', German: 'de' };
  const hasTr = () => typeof self !== 'undefined' && 'Translator' in self;
  B.canTranslate = async (from, to) => {
    if (!hasTr()) return 'none';
    try { return await self.Translator.availability({ sourceLanguage: from, targetLanguage: to }); } catch { return 'blocked'; }
  };
  const cache = new Map();
  const translator = async (from, to, onProgress) => {
    const k = from + '>' + to; if (cache.has(k)) return cache.get(k);
    const p = self.Translator.create({ sourceLanguage: from, targetLanguage: to, monitor(m) { m.addEventListener('downloadprogress', (e) => onProgress && onProgress(e.loaded)); } });
    cache.set(k, p); p.catch(() => cache.delete(k)); return p;
  };
  const gloss = (text, glossary) => {
    let out = text;
    for (const line of String(glossary || '').split('\n')) { const m = line.match(/^\s*(.+?)\s*=\s*(.+?)\s*$/); if (!m) continue; out = out.replace(new RegExp('(^|[^\\p{L}])(' + m[1].replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + ')(?=[^\\p{L}]|$)', 'giu'), (_, a) => a + m[2]); }
    return out;
  };
  B.translate = async (text, { from = 'auto', to = 'English', glossary = '', html = false, onProgress } = {}) => {
    const tgt = B.CODES[to] || 'en'; const src = from === 'auto' ? B.lang(html ? text.replace(/<[^>]+>/g, ' ') : text) : (B.CODES[from] || 'en');
    if (src === tgt) return text;
    const a = await B.canTranslate(src, tgt);
    if (a === 'none') throw new HQ.ValidationError('This browser has no built-in translator. Translation without any service needs Chrome 138 or newer on a computer.');
    if (a === 'blocked') throw new HQ.ValidationError('The browser\'s built-in translator is not allowed inside this page. Open Headquarters in its own Chrome window, or install it as an app, to translate.');
    if (a === 'unavailable') throw new HQ.ValidationError(`The browser's built-in translator does not offer ${from === 'auto' ? 'this language' : from} to ${to}.`);
    const T = await translator(src, tgt, onProgress);
    const run = (s) => (s.trim() ? T.translate(gloss(s, glossary)) : Promise.resolve(s));
    if (!html) { const paras = text.split(/(\n+)/); return (await Promise.all(paras.map((p) => (/^\n+$/.test(p) ? p : run(p))))).join(''); }
    const doc = new DOMParser().parseFromString('<div>' + text + '</div>', 'text/html'); const nodes = []; const w = doc.createTreeWalker(doc.body, NodeFilter.SHOW_TEXT); while (w.nextNode()) if (w.currentNode.nodeValue.trim()) nodes.push(w.currentNode);
    for (const n of nodes) { const lead = n.nodeValue.match(/^\s*/)[0], tail = n.nodeValue.match(/\s*$/)[0]; n.nodeValue = lead + (await run(n.nodeValue.trim())) + tail; }
    return doc.body.firstChild.innerHTML;
  };
})();
