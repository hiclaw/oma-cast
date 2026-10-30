const test = require("node:test")
const assert = require("node:assert")
const D = require("../core/Dictionary.js")
const RootSearch = require("../core/RootSearch.js")
const Ranker = require("../core/Ranker.js")
const Frecency = require("../core/Frecency.js")

test("dictionary: row id matches the root-search constant", () => {
  assert.equal(D.ID, RootSearch.DICTIONARY_ID)
})

test("dictionary: the section sits above results and offers detail first", () => {
  const ctx = {
    commands: {}, frecency: {}, nowMs: Date.now(), sensitivity: "medium", filter: "all",
    dictionaryCandidate: D.candidate(ENTRY)
  }
  const sections = RootSearch.rootSections([], "apple", ctx, { Ranker, Frecency })
  assert.deepEqual(sections.map((s) => s.id), ["dictionary", "fallback-commands"])
  assert.equal(sections[0].rows[0].candidate.kind, "dictionary")

  const actions = RootSearch.actionsFor({ kind: "dictionary" })
  assert.deepEqual(actions.map((a) => a.id), ["open-definition", "copy-translation", "paste-translation", "copy-word"])
  assert.equal(actions[0].shortcut, "↵")
})

test("dictionary: an exact app or command title keeps Enter", () => {
  const ctx = {
    commands: {}, frecency: {}, nowMs: Date.now(), sensitivity: "medium", filter: "all",
    dictionaryCandidate: D.candidate(ENTRY)
  }
  const app = {
    id: "app:apple", type: "application", kind: "app", title: "apple", subtitle: "",
    keywords: [], rootSearch: { when: "always" }
  }
  const sections = RootSearch.rootSections([app], "apple", ctx, { Ranker, Frecency })
  assert.deepEqual(sections.map((s) => s.id), ["results", "dictionary", "fallback-commands"])
  assert.equal(sections[0].rows[0].candidate.id, "app:apple")
})

const ENTRY = {
  word: "apple",
  phonetic: "'æpl",
  translation: "n. 苹果, 家伙\\n[医] 苹果",
  definition: "n. fruit with red or yellow or green skin",
  pos: "",
  collins: 3,
  oxford: 1,
  tag: "zk gk",
  bnc: 2446,
  frq: 2695,
  exchange: "s:apples"
}

test("dictionary: recognizes English headwords and phrases", () => {
  assert.equal(D.looksLikeWord("apple"), true)
  assert.equal(D.looksLikeWord("take off"), true)
  assert.equal(D.looksLikeWord("mother-in-law"), true)
  assert.equal(D.looksLikeWord("O’Brien"), true)
  assert.equal(D.looksLikeWord("café"), true)
  assert.equal(D.normalize("  take   off "), "take off")
  assert.equal(D.normalize("O’Brien"), "O'Brien")
  assert.equal(D.looksLikeWord("苹果"), false)
  assert.equal(D.looksLikeWord("hello world foo bar"), false)
  assert.equal(D.looksLikeWord("a".repeat(D.MAX_LENGTH + 1)), false)
  assert.equal(D.looksLikeWord(""), false)
})

test("dictionary: lookup SQL quotes apostrophes and prefers the exact headword", () => {
  const sql = D.lookupSql("O'Brien")
  assert.match(sql, /e\.word = 'O''Brien' COLLATE NOCASE/)
  assert.match(sql, /f\.form = 'O''Brien' COLLATE NOCASE/)
  assert.match(sql, /ORDER BY exact DESC LIMIT 1/)
})

test("dictionary: parses sqlite3 -json output and survives bad input", () => {
  assert.deepEqual(D.parse('[{"word":"apple"}]'), { word: "apple" })
  assert.equal(D.parse("[]"), null)
  assert.equal(D.parse("not json"), null)
  assert.equal(D.parse(""), null)
})

test("dictionary: cleans ECDICT literal newlines", () => {
  assert.equal(D.clean("a\\nb"), "a\nb")
  assert.deepEqual(D.textLines("n. 苹果\\n[医] 苹果"), ["n. 苹果", "[医] 苹果"])
  assert.deepEqual(D.textLines(""), [])
})

test("dictionary: labels word forms, exams and frequency", () => {
  assert.equal(
    D.exchangeText("p:went/d:gone/i:going/3:goes/s:goes"),
    "Past: went\nPast participle: gone\nPresent participle: going\nThird person: goes\nPlural: goes"
  )
  assert.equal(D.tagsText("zk gk cet4 toefl gre"), "Zhongkao · Gaokao · CET-4 · TOEFL · GRE")
  assert.equal(D.frequencyText(ENTRY), "BNC #2446 · COCA #2695")
  assert.equal(D.frequencyText({ bnc: 0, frq: 0 }), "")
})

test("dictionary: makes one row and one detail panel", () => {
  const row = D.candidate(ENTRY)
  assert.equal(row.id, D.ID)
  assert.equal(row.kind, "dictionary")
  assert.equal(row.title, "apple")
  assert.equal(row.subtitle, "/'æpl/ · n. 苹果, 家伙")

  const detail = D.definition(ENTRY)
  assert.equal(detail.title, "apple")
  assert.deepEqual(detail.rows.map((r) => r.label), ["Pronunciation", "Chinese", "English", "Word forms", "Exams", "Frequency", "Collins", "Oxford"])
  assert.equal(detail.rows.find((r) => r.label === "Chinese").value, "n. 苹果, 家伙\n[医] 苹果")
  assert.equal(detail.translation, "n. 苹果, 家伙\n[医] 苹果")
  assert.equal(detail.copy, "apple /'æpl/\nn. 苹果, 家伙\n[医] 苹果\n\nn. fruit with red or yellow or green skin")
})
