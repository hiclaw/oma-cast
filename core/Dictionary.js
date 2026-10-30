var ID = "dictionary:result"

// ECDICT headwords include phrases and hyphenated forms; anything longer or
// carrying non-Latin text is left to the normal root search.
var WORD = /^[A-Za-zÀ-ÖØ-öø-ÿ][A-Za-zÀ-ÖØ-öø-ÿ'’.\-]*(?: [A-Za-zÀ-ÖØ-öø-ÿ][A-Za-zÀ-ÖØ-öø-ÿ'’.\-]*){0,2}$/
var MAX_LENGTH = 48

var FORM_LABELS = {
  p: "Past", d: "Past participle", i: "Present participle", 3: "Third person",
  r: "Comparative", t: "Superlative", s: "Plural", 0: "Lemma", 1: "Related"
}

var TAG_LABELS = {
  zk: "Zhongkao", gk: "Gaokao", cet4: "CET-4", cet6: "CET-6",
  ky: "Kaoyan", toefl: "TOEFL", ielts: "IELTS", gre: "GRE"
}

function normalize(query) {
  return String(query == null ? "" : query).trim().replace(/\s+/g, " ").replace(/’/g, "'")
}

function looksLikeWord(query) {
  var q = normalize(query)
  return q.length > 0 && q.length <= MAX_LENGTH && WORD.test(q)
}

function sqlWord(query) {
  return normalize(query).replace(/'/g, "''")
}

// Exact headword first, then a word form (ran -> run). Both live in the same
// statement so one sqlite3 process answers a lookup.
function lookupSql(query) {
  var w = sqlWord(query)
  var cols = "e.word, e.phonetic, e.translation, e.definition, e.pos, e.collins, e.oxford, e.tag, e.bnc, e.frq, e.exchange"
  return "SELECT " + cols + ", 1 AS exact FROM entries e WHERE e.word = '" + w + "' COLLATE NOCASE"
    + " UNION ALL SELECT " + cols + ", 0 AS exact FROM forms f JOIN entries e ON e.rowid = f.entry WHERE f.form = '" + w + "' COLLATE NOCASE"
    + " ORDER BY exact DESC LIMIT 1"
}

function parse(text) {
  try {
    var rows = JSON.parse(String(text == null ? "" : text))
    return rows && rows.length ? rows[0] : null
  } catch (e) {
    return null
  }
}

// ECDICT stores line breaks as a literal \n inside its CSV fields.
function clean(value) {
  return String(value == null ? "" : value)
    .replace(/\\r/g, "")
    .replace(/\\n/g, "\n")
    .replace(/\r/g, "")
    .replace(/\n{3,}/g, "\n\n")
    .trim()
}

function textLines(value) {
  var cleanText = clean(value)
  if (!cleanText) return []
  return cleanText.split("\n").map(function(line) { return line.trim() }).filter(function(line) { return line })
}

function exchangeText(exchange) {
  var parts = clean(exchange).split("/")
  var out = []
  for (var i = 0; i < parts.length; i++) {
    var at = parts[i].indexOf(":")
    if (at < 1) continue
    var label = FORM_LABELS[parts[i].slice(0, at)]
    var value = parts[i].slice(at + 1).trim()
    if (label && value) out.push(label + ": " + value)
  }
  return out.join("\n")
}

function tagsText(tag) {
  var parts = clean(tag).split(/\s+/).filter(function(part) { return part })
  return parts.map(function(part) { return TAG_LABELS[part] || part.toUpperCase() }).join(" · ")
}

function stars(count) {
  var n = Math.max(0, Math.min(5, Number(count) || 0))
  var out = ""
  for (var i = 0; i < n; i++) out += "★"
  return out
}

function frequencyText(entry) {
  var parts = []
  if (Number(entry.bnc) > 0) parts.push("BNC #" + Number(entry.bnc))
  if (Number(entry.frq) > 0) parts.push("COCA #" + Number(entry.frq))
  return parts.join(" · ")
}

function translationText(entry) {
  var lines = textLines(entry.translation)
  if (lines.length) return lines.join("\n")
  return textLines(entry.definition).join("\n")
}

function copyText(entry) {
  var word = clean(entry.word)
  var phonetic = clean(entry.phonetic)
  var head = word + (phonetic ? " /" + phonetic + "/" : "")
  var translation = textLines(entry.translation).join("\n")
  var definition = textLines(entry.definition).join("\n")
  var out = head
  if (translation) out += "\n" + translation
  if (definition) out += "\n\n" + definition
  return out
}

function candidate(entry) {
  var phonetic = clean(entry.phonetic)
  var lines = textLines(entry.translation)
  var first = lines.length ? lines[0] : textLines(entry.definition)[0]
  var subtitle = phonetic ? "/" + phonetic + "/" : ""
  if (first) subtitle += (subtitle ? " · " : "") + first
  return {
    id: ID,
    type: "command",
    kind: "dictionary",
    title: clean(entry.word),
    subtitle: subtitle,
    typeLabel: "Dictionary",
    glyph: "",                 // nf-fa-book
    rootSearch: { when: "searching" }
  }
}

function definition(entry) {
  var rows = []
  var phonetic = clean(entry.phonetic)
  var translation = textLines(entry.translation).join("\n")
  var definitionText = textLines(entry.definition).join("\n")
  var pos = clean(entry.pos)
  var forms = exchangeText(entry.exchange)
  var tags = tagsText(entry.tag)
  var frequency = frequencyText(entry)
  var collins = stars(entry.collins)
  if (phonetic) rows.push({ label: "Pronunciation", value: "/" + phonetic + "/" })
  if (pos) rows.push({ label: "Part of speech", value: pos })
  if (translation) rows.push({ label: "Chinese", value: translation })
  if (definitionText) rows.push({ label: "English", value: definitionText })
  if (forms) rows.push({ label: "Word forms", value: forms })
  if (tags) rows.push({ label: "Exams", value: tags })
  if (frequency) rows.push({ label: "Frequency", value: frequency })
  if (collins) rows.push({ label: "Collins", value: collins })
  if (Number(entry.oxford) > 0) rows.push({ label: "Oxford", value: "Oxford 3000" })
  return {
    word: clean(entry.word),
    title: clean(entry.word),
    rows: rows,
    copy: copyText(entry),
    translation: translationText(entry),
    sentence: definitionText
  }
}

if (typeof module !== "undefined") {
  module.exports = {
    ID: ID,
    MAX_LENGTH: MAX_LENGTH,
    normalize: normalize,
    looksLikeWord: looksLikeWord,
    sqlWord: sqlWord,
    lookupSql: lookupSql,
    parse: parse,
    clean: clean,
    textLines: textLines,
    exchangeText: exchangeText,
    tagsText: tagsText,
    frequencyText: frequencyText,
    translationText: translationText,
    copyText: copyText,
    candidate: candidate,
    definition: definition
  }
}
