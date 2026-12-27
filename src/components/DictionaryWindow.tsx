import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  BookA,
  Check,
  Copy,
  FileCode2,
  Globe,
  History,
  Loader2,
  RefreshCw,
  Search,
  Shuffle,
  Star,
  Volume2,
  X,
} from 'lucide-react';
import {
  CATEGORY_LABELS,
  DICTIONARY_CATEGORIES,
  findLocalDictionaryEntry,
  getLetterCount,
  getSyllableCount,
  getWordOfTheDay,
  normalizeDictionaryWord,
  SORTED_DICTIONARY_ENTRIES,
  type DictionaryCategory,
  type DictionaryEntry,
} from '../lib/dictionaryData';
import {
  ACCENTUATION_RULES,
  CONFUSED_PAIRS,
  FIGURES_OF_SPEECH,
  HYPHEN_RULES,
} from '../lib/dictionaryReference';

const FAVORITES_STORAGE_KEY = 'wazzima-dictionary-favorites-v1';
const HISTORY_STORAGE_KEY = 'wazzima-dictionary-history-v1';
const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVXZ'.split('');

type SidebarTab = 'acervo' | 'favoritos' | 'historico' | 'az';
type ViewMode = 'verbetes' | 'guia';
type GuideSection = 'acentuacao' | 'hifen' | 'duvidas' | 'figuras';
type StressFilter = 'todos' | 'Oxítona' | 'Paroxítona' | 'Proparoxítona';

interface OnlineLookupResult {
  word: string;
  found: boolean;
  entries: Array<{
    word: string;
    partOfSpeech: string;
    etymology: string;
    definitions: Array<{ meaning: string; register?: string }>;
    source: 'dicionario-aberto';
  }>;
  cached?: boolean;
}

function readStringList(key: string): string[] {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed)
      ? parsed.filter((item): item is string => typeof item === 'string').slice(0, 120)
      : [];
  } catch {
    return [];
  }
}

function writeStringList(key: string, values: string[]): void {
  try {
    window.localStorage.setItem(key, JSON.stringify(values.slice(0, 120)));
  } catch {
    // Ignore storage quota errors
  }
}

function formatEntryAsPlainText(entry: DictionaryEntry): string {
  const lines: string[] = [];
  const sylCount = getSyllableCount(entry);
  const letCount = getLetterCount(entry.word);
  lines.push(`${entry.word} (${entry.syllables} · ${sylCount} síl. · ${letCount} letras · ${entry.stress})`);
  lines.push(`${entry.partOfSpeech}${entry.ipa ? ` · ${entry.ipa}` : ''}`);
  lines.push('');
  entry.definitions.forEach((def, idx) => {
    const reg = def.register ? `[${def.register}] ` : '';
    lines.push(`${idx + 1}. ${reg}${def.meaning}`);
    if (def.example) lines.push(`   "${def.example}"`);
  });
  if (entry.synonyms.length > 0) {
    lines.push('');
    lines.push(`Sinônimos: ${entry.synonyms.join(', ')}`);
  }
  if (entry.antonyms.length > 0) {
    lines.push(`Antônimos: ${entry.antonyms.join(', ')}`);
  }
  if (entry.wordFamily && entry.wordFamily.length > 0) {
    lines.push(`Família lexical: ${entry.wordFamily.join(', ')}`);
  }
  if (entry.collocations && entry.collocations.length > 0) {
    lines.push(`Expressões comuns: ${entry.collocations.join(' · ')}`);
  }
  if (entry.english || entry.spanish) {
    const tr = [
      entry.english ? `EN: ${entry.english}` : '',
      entry.spanish ? `ES: ${entry.spanish}` : '',
    ].filter(Boolean);
    lines.push(`Traduções: ${tr.join(' · ')}`);
  }
  if (entry.etymology) {
    lines.push(`Etimologia: ${entry.etymology}`);
  }
  if (entry.regency) {
    lines.push(`Regência: ${entry.regency}`);
  }
  if (entry.orthographyTip) {
    lines.push(`Acordo Ortográfico: ${entry.orthographyTip}`);
  }
  if (entry.forms && entry.forms.length > 0) {
    lines.push(`Formas: ${entry.forms.join(' · ')}`);
  }
  return lines.join('\n');
}

function formatEntryAsWikitext(entry: DictionaryEntry): string {
  const lines: string[] = [];
  const sylCount = getSyllableCount(entry);
  const letCount = getLetterCount(entry.word);
  lines.push(`== ${entry.word} ==`);
  lines.push(
    `'''Sílabas:''' ${entry.syllables} (${sylCount}) · '''Letras:''' ${letCount} · '''Tonicidade:''' ${entry.stress} · '''Classe:''' ${entry.partOfSpeech}`
  );
  if (entry.ipa) lines.push(`'''Pronúncia (IPA):''' <code>${entry.ipa}</code>`);
  lines.push('');
  lines.push('=== Definições ===');
  entry.definitions.forEach((def) => {
    const reg = def.register ? `''(${def.register})'' ` : '';
    lines.push(`# ${reg}${def.meaning}`);
    if (def.example) lines.push(`#: ''"${def.example}"''`);
  });
  if (entry.synonyms.length > 0) {
    lines.push('');
    lines.push(`'''Sinônimos:''' ${entry.synonyms.join(', ')}`);
  }
  if (entry.antonyms.length > 0) {
    lines.push(`'''Antônimos:''' ${entry.antonyms.join(', ')}`);
  }
  if (entry.wordFamily && entry.wordFamily.length > 0) {
    lines.push(`'''Família lexical:''' ${entry.wordFamily.join(', ')}`);
  }
  if (entry.collocations && entry.collocations.length > 0) {
    lines.push(`'''Expressões comuns:''' ${entry.collocations.join(' · ')}`);
  }
  if (entry.english || entry.spanish) {
    const tr = [
      entry.english ? `Inglês: ''${entry.english}''` : '',
      entry.spanish ? `Espanhol: ''${entry.spanish}''` : '',
    ].filter(Boolean);
    lines.push(`'''Traduções de referência:''' ${tr.join(' · ')}`);
  }
  if (entry.etymology) {
    lines.push('');
    lines.push(`=== Etimologia ===`);
    lines.push(entry.etymology);
  }
  if (entry.regency) {
    lines.push('');
    lines.push(`'''Regência:''' ${entry.regency}`);
  }
  if (entry.orthographyTip) {
    lines.push(`'''Acordo Ortográfico:''' ${entry.orthographyTip}`);
  }
  return lines.join('\n');
}

export function DictionaryWindow() {
  const wordOfTheDay = useMemo(() => getWordOfTheDay(), []);

  const [query, setQuery] = useState('');
  const [viewMode, setViewMode] = useState<ViewMode>('verbetes');
  const [guideSection, setGuideSection] = useState<GuideSection>('acentuacao');
  const [sidebarTab, setSidebarTab] = useState<SidebarTab>('acervo');
  const [selectedCategory, setSelectedCategory] = useState<'todos' | DictionaryCategory>('todos');
  const [selectedStress, setSelectedStress] = useState<StressFilter>('todos');
  const [selectedLetter, setSelectedLetter] = useState<string>('todos');
  const [activeWord, setActiveWord] = useState<string>(wordOfTheDay.word);
  const [onlineResult, setOnlineResult] = useState<OnlineLookupResult | null>(null);
  const [onlineLoading, setOnlineLoading] = useState(false);
  const [onlineError, setOnlineError] = useState<string | null>(null);
  const [favorites, setFavorites] = useState<string[]>(() => readStringList(FAVORITES_STORAGE_KEY));
  const [history, setHistory] = useState<string[]>(() => readStringList(HISTORY_STORAGE_KEY));
  const [fontScale, setFontScale] = useState<number>(1);
  const [copiedMode, setCopiedMode] = useState<'text' | 'wiki' | null>(null);
  const [speaking, setSpeaking] = useState(false);

  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const copyTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
      if (copyTimerRef.current) window.clearTimeout(copyTimerRef.current);
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
    };
  }, []);

  const pushHistory = useCallback((word: string) => {
    const clean = word.trim();
    if (!clean) return;
    setHistory((prev) => {
      const normalized = normalizeDictionaryWord(clean);
      const next = [clean, ...prev.filter((w) => normalizeDictionaryWord(w) !== normalized)].slice(0, 40);
      writeStringList(HISTORY_STORAGE_KEY, next);
      return next;
    });
  }, []);

  const toggleFavorite = useCallback((word: string) => {
    const clean = word.trim();
    if (!clean) return;
    const normalized = normalizeDictionaryWord(clean);
    setFavorites((prev) => {
      const exists = prev.some((item) => normalizeDictionaryWord(item) === normalized);
      const next = exists
        ? prev.filter((item) => normalizeDictionaryWord(item) !== normalized)
        : [clean, ...prev];
      writeStringList(FAVORITES_STORAGE_KEY, next);
      return next;
    });
  }, []);

  const lookupOnline = useCallback(
    async (rawWord: string) => {
      const target = rawWord.trim();
      if (!target) return;

      abortRef.current?.abort();
      const controller = new AbortController();
      abortRef.current = controller;

      setOnlineLoading(true);
      setOnlineError(null);
      setOnlineResult(null);
      setActiveWord(target);

      try {
        const res = await fetch(`/api/dictionary?word=${encodeURIComponent(target.toLowerCase())}`, {
          signal: controller.signal,
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          throw new Error(
            typeof data?.error === 'string'
              ? data.error
              : 'Não foi possível consultar o dicionário online.'
          );
        }
        if (controller.signal.aborted) return;
        const result = data as OnlineLookupResult;
        setOnlineResult(result);
        if (result.found) {
          pushHistory(result.entries[0]?.word || target);
        }
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') return;
        setOnlineError(
          err instanceof Error
            ? err.message
            : 'Serviço online indisponível no momento.'
        );
      } finally {
        if (!controller.signal.aborted) {
          setOnlineLoading(false);
        }
      }
    },
    [pushHistory]
  );

  const selectWord = useCallback(
    (word: string, options?: { preferOnline?: boolean }) => {
      const clean = word.trim();
      if (!clean) return;
      setViewMode('verbetes');
      const local = findLocalDictionaryEntry(clean);
      if (local && !options?.preferOnline) {
        abortRef.current?.abort();
        setOnlineLoading(false);
        setOnlineError(null);
        setOnlineResult(null);
        setActiveWord(local.word);
        pushHistory(local.word);
      } else {
        void lookupOnline(clean);
      }
    },
    [lookupOnline, pushHistory]
  );

  const handleSearchSubmit = useCallback(
    (e: React.FormEvent) => {
      e.preventDefault();
      const trimmed = query.trim();
      if (!trimmed) return;
      const local = findLocalDictionaryEntry(trimmed);
      if (local) {
        selectWord(local.word);
      } else {
        void lookupOnline(trimmed);
      }
    },
    [lookupOnline, query, selectWord]
  );

  const handleRandomWord = useCallback(() => {
    const pool =
      SORTED_DICTIONARY_ENTRIES.length > 1
        ? SORTED_DICTIONARY_ENTRIES.filter((entry) => entry.word !== activeWord)
        : SORTED_DICTIONARY_ENTRIES;
    const pick = pool[Math.floor(Math.random() * pool.length)];
    if (pick) selectWord(pick.word);
  }, [activeWord, selectWord]);

  const activeLocalEntry = useMemo(
    () => findLocalDictionaryEntry(activeWord),
    [activeWord]
  );

  const displayedEntry: DictionaryEntry | null = useMemo(() => {
    if (onlineResult && onlineResult.found && onlineResult.entries.length > 0 && !activeLocalEntry) {
      const primary = onlineResult.entries[0];
      return {
        word: primary.word,
        syllables: primary.word,
        stress: 'Paroxítona',
        partOfSpeech: primary.partOfSpeech,
        category: 'cultura',
        ipa: '',
        definitions: primary.definitions.map((d) => ({
          meaning: d.meaning,
          register: d.register,
        })),
        synonyms: [],
        antonyms: [],
        etymology: primary.etymology || '',
        source: 'dicionario-aberto',
      };
    }
    return activeLocalEntry ?? null;
  }, [activeLocalEntry, onlineResult]);

  const filteredEntries = useMemo(() => {
    const q = normalizeDictionaryWord(query);

    let list = SORTED_DICTIONARY_ENTRIES;
    if (sidebarTab === 'az' && selectedLetter !== 'todos') {
      list = list.filter(
        (entry) => normalizeDictionaryWord(entry.word).charAt(0).toUpperCase() === selectedLetter
      );
    }
    if (sidebarTab === 'acervo' && selectedCategory !== 'todos') {
      list = list.filter((entry) => entry.category === selectedCategory);
    }
    if (sidebarTab === 'acervo' && selectedStress !== 'todos') {
      list = list.filter((entry) => entry.stress === selectedStress);
    }
    if (q) {
      list = list.filter((entry) => {
        const w = normalizeDictionaryWord(entry.word);
        if (w.includes(q)) return true;
        if (entry.synonyms.some((s) => normalizeDictionaryWord(s).includes(q))) return true;
        if (entry.wordFamily?.some((f) => normalizeDictionaryWord(f).includes(q))) return true;
        if (entry.definitions.some((d) => normalizeDictionaryWord(d.meaning).includes(q))) return true;
        return false;
      });
    }
    return list;
  }, [query, selectedCategory, selectedLetter, selectedStress, sidebarTab]);

  const activeIsFavorite = useMemo(() => {
    const key = normalizeDictionaryWord(displayedEntry?.word || activeWord);
    return key ? favorites.some((f) => normalizeDictionaryWord(f) === key) : false;
  }, [activeWord, displayedEntry?.word, favorites]);

  const handleCopy = useCallback(
    async (mode: 'text' | 'wiki') => {
      if (!displayedEntry) return;
      const content =
        mode === 'wiki'
          ? formatEntryAsWikitext(displayedEntry)
          : formatEntryAsPlainText(displayedEntry);
      try {
        await navigator.clipboard.writeText(content);
        setCopiedMode(mode);
        if (copyTimerRef.current) window.clearTimeout(copyTimerRef.current);
        copyTimerRef.current = window.setTimeout(() => setCopiedMode(null), 1800);
      } catch {
        setCopiedMode(null);
      }
    },
    [displayedEntry]
  );

  const handleSpeak = useCallback((text: string) => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = 'pt-BR';
    utterance.rate = 0.92;
    utterance.onstart = () => setSpeaking(true);
    utterance.onend = () => setSpeaking(false);
    utterance.onerror = () => setSpeaking(false);
    window.speechSynthesis.speak(utterance);
  }, []);

  const clearHistory = useCallback(() => {
    setHistory([]);
    writeStringList(HISTORY_STORAGE_KEY, []);
  }, []);

  const activeNormalized = normalizeDictionaryWord(activeWord);

  return (
    <div className="flex h-full min-h-0 flex-col bg-[#fbf9f5] text-stone-900 dark:bg-[#0d1320] dark:text-slate-100">
      {/* Top editorial bar */}
      <header className="flex flex-wrap items-center justify-between gap-4 border-b border-stone-200 px-5 py-3 dark:border-slate-800/90">
        <div className="flex items-center gap-2.5 whitespace-nowrap shrink-0">
          <BookA className="h-4.5 w-4.5 text-amber-700 dark:text-amber-400" />
          <h1 className="font-serif-wiki text-base font-semibold tracking-tight text-stone-900 dark:text-slate-100">
            Dicionário da Língua Portuguesa
          </h1>
        </div>

        <form onSubmit={handleSearchSubmit} className="relative flex min-w-[220px] flex-1 max-w-md items-center">
          <Search className="pointer-events-none absolute left-3 h-3.5 w-3.5 text-stone-400 dark:text-slate-400" />
          <input
            ref={searchInputRef}
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Buscar palavra, sinônimo ou definição…"
            aria-label="Buscar palavra no dicionário"
            className="w-full rounded-md border border-stone-300 bg-white py-1.5 pl-9 pr-16 text-xs text-stone-900 placeholder:text-stone-400 focus:border-amber-700 focus:outline-none dark:border-slate-700 dark:bg-slate-900/90 dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:border-amber-400"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery('')}
              aria-label="Limpar busca"
              className="absolute right-12 rounded p-0.5 text-stone-400 transition-colors hover:text-stone-700 dark:hover:text-slate-200"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
          <button
            type="submit"
            disabled={!query.trim()}
            className="absolute right-1.5 rounded bg-stone-900 px-2 py-1 text-[11px] font-medium text-white transition-colors hover:bg-stone-700 disabled:opacity-40 whitespace-nowrap shrink-0 dark:bg-amber-500/90 dark:text-slate-950 dark:hover:bg-amber-400"
          >
            Ir
          </button>
        </form>

        <div className="flex items-center gap-2 shrink-0">
          <div className="flex items-center rounded-md border border-stone-300 bg-stone-100 p-0.5 dark:border-slate-700 dark:bg-slate-900">
            <button
              type="button"
              onClick={() => setViewMode('verbetes')}
              className={`rounded px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                viewMode === 'verbetes'
                  ? 'bg-white text-stone-900 shadow-xs dark:bg-slate-800 dark:text-amber-300'
                  : 'text-stone-600 hover:text-stone-900 dark:text-slate-400 dark:hover:text-slate-100'
              }`}
            >
              Verbetes
            </button>
            <button
              type="button"
              onClick={() => setViewMode('guia')}
              className={`rounded px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                viewMode === 'guia'
                  ? 'bg-white text-stone-900 shadow-xs dark:bg-slate-800 dark:text-amber-300'
                  : 'text-stone-600 hover:text-stone-900 dark:text-slate-400 dark:hover:text-slate-100'
              }`}
            >
              Guia da Língua
            </button>
          </div>
          <button
            type="button"
            onClick={() => selectWord(wordOfTheDay.word)}
            className="hidden sm:inline-flex rounded-md px-2.5 py-1.5 text-xs font-medium text-stone-700 transition-colors hover:bg-stone-200/70 whitespace-nowrap shrink-0 dark:text-slate-300 dark:hover:bg-slate-800"
          >
            Palavra do dia
          </button>
          <button
            type="button"
            onClick={handleRandomWord}
            className="flex items-center gap-1.5 rounded-md border border-stone-300 px-2.5 py-1.5 text-xs font-medium text-stone-800 transition-colors hover:bg-stone-100 whitespace-nowrap shrink-0 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            <Shuffle className="h-3.5 w-3.5" />
            <span>Aleatória</span>
          </button>
        </div>
      </header>

      {/* Main two-column editorial layout */}
      <div className="flex min-h-0 flex-1 overflow-hidden">
        {/* Left index rail */}
        <aside className="flex w-64 shrink-0 flex-col border-r border-stone-200 bg-stone-100/60 dark:border-slate-800/90 dark:bg-slate-950/40 lg:w-72">
          {/* Mode segmented tabs */}
          <nav
            aria-label="Navegação do dicionário"
            className="grid grid-cols-4 gap-0.5 border-b border-stone-200 p-1.5 dark:border-slate-800"
          >
            {(
              [
                { id: 'acervo', label: 'Acervo' },
                { id: 'az', label: 'A–Z' },
                { id: 'favoritos', label: 'Salvos' },
                { id: 'historico', label: 'Hist.' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setSidebarTab(tab.id)}
                className={`rounded px-2 py-1.5 text-[11px] font-medium transition-colors whitespace-nowrap shrink-0 ${
                  sidebarTab === tab.id
                    ? 'bg-white text-stone-900 shadow-xs dark:bg-slate-800 dark:text-amber-300'
                    : 'text-stone-600 hover:text-stone-900 dark:text-slate-400 dark:hover:text-slate-200'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </nav>

          {/* Secondary filters depending on active sidebar tab */}
          {sidebarTab === 'acervo' && (
            <div className="border-b border-stone-200 px-3 py-2 space-y-2 dark:border-slate-800">
              <div className="flex flex-wrap gap-x-2.5 gap-y-1 text-[11px]">
                {DICTIONARY_CATEGORIES.map((cat) => (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => setSelectedCategory(cat.id)}
                    className={`transition-colors whitespace-nowrap shrink-0 ${
                      selectedCategory === cat.id
                        ? 'font-semibold text-amber-800 underline underline-offset-4 dark:text-amber-400'
                        : 'text-stone-500 hover:text-stone-900 dark:text-slate-400 dark:hover:text-slate-100'
                    }`}
                  >
                    {cat.label}
                  </button>
                ))}
              </div>
              <div className="flex flex-wrap items-center gap-x-2 gap-y-1 border-t border-stone-200/80 pt-1.5 text-[10px] dark:border-slate-800/80">
                <span className="text-stone-400 dark:text-slate-500">Tonicidade:</span>
                {(['todos', 'Oxítona', 'Paroxítona', 'Proparoxítona'] as const).map((st) => (
                  <button
                    key={st}
                    type="button"
                    onClick={() => setSelectedStress(st)}
                    className={`transition-colors whitespace-nowrap shrink-0 ${
                      selectedStress === st
                        ? 'font-semibold text-amber-800 underline underline-offset-2 dark:text-amber-400'
                        : 'text-stone-500 hover:text-stone-900 dark:text-slate-400 dark:hover:text-slate-200'
                    }`}
                  >
                    {st === 'todos' ? 'Todas' : st}
                  </button>
                ))}
              </div>
            </div>
          )}

          {sidebarTab === 'az' && (
            <div className="flex flex-wrap gap-0.5 border-b border-stone-200 p-2 dark:border-slate-800">
              <button
                type="button"
                onClick={() => setSelectedLetter('todos')}
                className={`rounded px-1.5 py-0.5 text-[10px] font-medium transition-colors ${
                  selectedLetter === 'todos'
                    ? 'bg-stone-900 text-white dark:bg-amber-500 dark:text-slate-950'
                    : 'text-stone-600 hover:bg-stone-200 dark:text-slate-400 dark:hover:bg-slate-800'
                }`}
              >
                Tudo
              </button>
              {ALPHABET.map((letter) => (
                <button
                  key={letter}
                  type="button"
                  onClick={() => setSelectedLetter(letter)}
                  className={`h-5 w-5 rounded font-mono-wiki text-[10px] font-medium transition-colors ${
                    selectedLetter === letter
                      ? 'bg-stone-900 text-white dark:bg-amber-500 dark:text-slate-950'
                      : 'text-stone-600 hover:bg-stone-200 dark:text-slate-400 dark:hover:bg-slate-800'
                  }`}
                >
                  {letter}
                </button>
              ))}
            </div>
          )}

          {/* Sidebar word list */}
          <div className="min-h-0 flex-1 overflow-y-auto px-2 py-2">
            {(sidebarTab === 'acervo' || sidebarTab === 'az') && (
              <>
                <div className="flex items-center justify-between px-2 pb-1.5 text-[11px] text-stone-500 tabular-nums dark:text-slate-400">
                  <span>{filteredEntries.length} verbete(s)</span>
                  {query.trim() && (
                    <button
                      type="button"
                      onClick={() => void lookupOnline(query.trim())}
                      className="text-amber-800 hover:underline dark:text-amber-400"
                    >
                      Buscar online
                    </button>
                  )}
                </div>

                {filteredEntries.length === 0 ? (
                  <div className="px-2 py-6 text-center text-xs text-stone-500 dark:text-slate-400">
                    <p>Nenhum verbete local encontrado para &ldquo;{query}&rdquo;.</p>
                    {query.trim() && (
                      <button
                        type="button"
                        onClick={() => void lookupOnline(query.trim())}
                        className="mt-3 inline-flex items-center gap-1.5 rounded-md border border-stone-300 px-3 py-1.5 text-xs font-medium text-stone-800 transition-colors hover:bg-white dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                      >
                        <Globe className="h-3.5 w-3.5" />
                        <span>Consultar online</span>
                      </button>
                    )}
                  </div>
                ) : (
                  <ul className="space-y-0.5">
                    {filteredEntries.map((entry) => {
                      const isActive =
                        normalizeDictionaryWord(entry.word) === activeNormalized && !onlineResult;
                      return (
                        <li key={entry.word}>
                          <button
                            type="button"
                            onClick={() => selectWord(entry.word)}
                            className={`flex w-full items-baseline justify-between gap-2 rounded-md px-2.5 py-2 text-left transition-colors ${
                              isActive
                                ? 'bg-white text-stone-950 shadow-xs dark:bg-slate-800 dark:text-amber-200'
                                : 'text-stone-700 hover:bg-stone-200/60 dark:text-slate-300 dark:hover:bg-slate-800/60'
                            }`}
                          >
                            <span className="font-serif-wiki text-sm font-medium truncate">
                              {entry.word}
                            </span>
                            <span className="text-[10px] text-stone-500 shrink-0 dark:text-slate-500">
                              {CATEGORY_LABELS[entry.category]}
                            </span>
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </>
            )}

            {sidebarTab === 'favoritos' && (
              <div className="px-1">
                <p className="px-2 pb-1.5 text-[11px] text-stone-500 tabular-nums dark:text-slate-400">
                  {favorites.length} palavra(s) salva(s)
                </p>
                {favorites.length === 0 ? (
                  <p className="px-2 py-8 text-center text-xs text-stone-500 dark:text-slate-400">
                    Use o botão de estrela em um verbete para guardar suas palavras favoritas.
                  </p>
                ) : (
                  <ul className="space-y-0.5">
                    {favorites.map((word) => (
                      <li key={word} className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => selectWord(word)}
                          className={`flex-1 rounded-md px-2.5 py-2 text-left font-serif-wiki text-sm transition-colors ${
                            normalizeDictionaryWord(word) === activeNormalized
                              ? 'bg-white text-stone-950 shadow-xs dark:bg-slate-800 dark:text-amber-200'
                              : 'text-stone-700 hover:bg-stone-200/60 dark:text-slate-300 dark:hover:bg-slate-800/60'
                          }`}
                        >
                          {word}
                        </button>
                        <button
                          type="button"
                          onClick={() => toggleFavorite(word)}
                          aria-label={`Remover ${word} dos favoritos`}
                          className="rounded p-1.5 text-stone-400 transition-colors hover:text-amber-600 dark:hover:text-amber-400"
                        >
                          <Star className="h-3.5 w-3.5 fill-amber-500 text-amber-500" />
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            )}

            {sidebarTab === 'historico' && (
              <div className="px-1">
                <div className="flex items-center justify-between px-2 pb-1.5 text-[11px] text-stone-500 dark:text-slate-400">
                  <span className="tabular-nums">{history.length} consulta(s)</span>
                  {history.length > 0 && (
                    <button
                      type="button"
                      onClick={clearHistory}
                      className="text-stone-500 hover:text-rose-600 dark:hover:text-rose-400"
                    >
                      Limpar
                    </button>
                  )}
                </div>
                {history.length === 0 ? (
                  <div className="px-2 py-8 text-center text-xs text-stone-500 dark:text-slate-400">
                    <History className="mx-auto mb-2 h-4 w-4 opacity-50" />
                    <p>Suas consultas recentes aparecerão aqui.</p>
                  </div>
                ) : (
                  <ul className="space-y-0.5">
                    {history.map((word) => (
                      <li key={word}>
                        <button
                          type="button"
                          onClick={() => selectWord(word)}
                          className={`flex w-full items-center justify-between rounded-md px-2.5 py-2 text-left font-serif-wiki text-sm transition-colors ${
                            normalizeDictionaryWord(word) === activeNormalized
                              ? 'bg-white text-stone-950 shadow-xs dark:bg-slate-800 dark:text-amber-200'
                              : 'text-stone-700 hover:bg-stone-200/60 dark:text-slate-300 dark:hover:bg-slate-800/60'
                          }`}
                        >
                          <span className="truncate">{word}</span>
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            )}
          </div>
        </aside>

        {/* Right editorial reading canvas */}
        <main className="min-w-0 flex-1 overflow-y-auto px-6 py-8 lg:px-12 lg:py-10">
          {viewMode === 'guia' ? (
            <div className="mx-auto max-w-2xl">
              <div className="border-b border-stone-300 pb-5 dark:border-slate-800">
                <p className="text-xs tracking-widest uppercase text-stone-500 dark:text-slate-400">
                  Referência rápida · Acordo Ortográfico
                </p>
                <h2 className="mt-2 font-serif-wiki text-3xl font-semibold tracking-tight text-stone-950 dark:text-slate-50">
                  Guia da Língua Portuguesa
                </h2>
                <nav
                  aria-label="Seções do Guia da Língua"
                  className="mt-4 flex flex-wrap gap-1 rounded-md bg-stone-200/70 p-1 dark:bg-slate-900"
                >
                  {(
                    [
                      { id: 'acentuacao', label: 'Acentuação' },
                      { id: 'hifen', label: 'Uso do hífen' },
                      { id: 'duvidas', label: 'Dúvidas frequentes' },
                      { id: 'figuras', label: 'Figuras de linguagem' },
                    ] as const
                  ).map((sec) => (
                    <button
                      key={sec.id}
                      type="button"
                      onClick={() => setGuideSection(sec.id)}
                      className={`rounded px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                        guideSection === sec.id
                          ? 'bg-white text-stone-900 shadow-xs dark:bg-slate-800 dark:text-amber-300'
                          : 'text-stone-600 hover:text-stone-900 dark:text-slate-400 dark:hover:text-slate-100'
                      }`}
                    >
                      {sec.label}
                    </button>
                  ))}
                </nav>
              </div>

              {guideSection === 'acentuacao' && (
                <div className="divide-y divide-stone-200 dark:divide-slate-800">
                  {ACCENTUATION_RULES.map((item) => (
                    <section key={item.title} className="py-5">
                      <h3 className="font-serif-wiki text-lg font-semibold text-stone-900 dark:text-slate-100">
                        {item.title}
                      </h3>
                      <p className="mt-1.5 text-sm leading-relaxed text-stone-700 dark:text-slate-300">
                        {item.rule}
                      </p>
                      <p className="mt-2.5 text-xs leading-relaxed text-stone-500 dark:text-slate-400">
                        Exemplos: <span className="font-serif-wiki italic text-stone-800 dark:text-slate-200">{item.examples.join(' · ')}</span>
                      </p>
                    </section>
                  ))}
                </div>
              )}

              {guideSection === 'hifen' && (
                <div className="divide-y divide-stone-200 dark:divide-slate-800">
                  {HYPHEN_RULES.map((item) => (
                    <section key={item.title} className="py-5">
                      <h3 className="font-serif-wiki text-lg font-semibold text-stone-900 dark:text-slate-100">
                        {item.title}
                      </h3>
                      <p className="mt-1.5 text-sm leading-relaxed text-stone-700 dark:text-slate-300">
                        {item.rule}
                      </p>
                      <p className="mt-2.5 text-xs leading-relaxed text-stone-500 dark:text-slate-400">
                        Exemplos: <span className="font-serif-wiki italic text-stone-800 dark:text-slate-200">{item.examples.join(' · ')}</span>
                      </p>
                    </section>
                  ))}
                </div>
              )}

              {guideSection === 'duvidas' && (
                <div className="divide-y divide-stone-200 dark:divide-slate-800">
                  {CONFUSED_PAIRS.map((item) => (
                    <section key={item.pair} className="py-5">
                      <h3 className="font-serif-wiki text-lg font-semibold text-stone-900 dark:text-slate-100">
                        {item.pair}
                      </h3>
                      <p className="mt-1.5 text-sm leading-relaxed text-stone-700 dark:text-slate-300">
                        {item.distinction}
                      </p>
                      <ul className="mt-2.5 space-y-1 font-serif-wiki text-sm italic text-stone-600 dark:text-slate-400">
                        {item.examples.map((ex) => (
                          <li key={ex}>&ldquo;{ex}&rdquo;</li>
                        ))}
                      </ul>
                    </section>
                  ))}
                </div>
              )}

              {guideSection === 'figuras' && (
                <div className="divide-y divide-stone-200 dark:divide-slate-800">
                  {FIGURES_OF_SPEECH.map((item) => (
                    <section key={item.name} className="py-5">
                      <div className="flex flex-wrap items-baseline justify-between gap-2">
                        <h3 className="font-serif-wiki text-lg font-semibold text-stone-900 dark:text-slate-100">
                          {item.name}
                        </h3>
                        {item.lookupWord && (
                          <button
                            type="button"
                            onClick={() => selectWord(item.lookupWord!)}
                            className="text-xs text-amber-800 underline decoration-amber-300 underline-offset-4 hover:text-amber-950 dark:text-amber-400 dark:decoration-amber-500/40"
                          >
                            Ver verbete &ldquo;{item.lookupWord}&rdquo;
                          </button>
                        )}
                      </div>
                      <p className="mt-1.5 text-sm leading-relaxed text-stone-700 dark:text-slate-300">
                        {item.definition}
                      </p>
                      <p className="mt-2 font-serif-wiki text-sm italic text-stone-600 dark:text-slate-400">
                        {item.example}
                      </p>
                    </section>
                  ))}
                </div>
              )}
            </div>
          ) : onlineLoading ? (
            <div className="mx-auto flex max-w-2xl flex-col items-center justify-center py-20 text-center">
              <Loader2 className="h-6 w-6 animate-spin text-amber-700 dark:text-amber-400" />
              <p className="mt-3 text-sm text-stone-600 dark:text-slate-300">
                Consultando &ldquo;{activeWord}&rdquo; no Dicionário Aberto…
              </p>
            </div>
          ) : onlineError ? (
            <div className="mx-auto max-w-2xl border-t border-b border-stone-200 py-10 dark:border-slate-800">
              <p className="text-xs tracking-widest uppercase text-rose-700 dark:text-rose-400">
                Consulta indisponível
              </p>
              <h2 className="mt-2 font-serif-wiki text-2xl font-semibold text-stone-900 dark:text-slate-100">
                Não foi possível carregar &ldquo;{activeWord}&rdquo;
              </h2>
              <p className="mt-2 text-sm text-stone-600 dark:text-slate-400">{onlineError}</p>
              <div className="mt-5 flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={() => void lookupOnline(activeWord)}
                  className="inline-flex items-center gap-1.5 rounded-md bg-stone-900 px-3.5 py-2 text-xs font-medium text-white transition-colors hover:bg-stone-700 dark:bg-amber-500 dark:text-slate-950 dark:hover:bg-amber-400"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  <span>Tentar novamente</span>
                </button>
                <button
                  type="button"
                  onClick={() => selectWord(wordOfTheDay.word)}
                  className="rounded-md border border-stone-300 px-3.5 py-2 text-xs font-medium text-stone-700 transition-colors hover:bg-stone-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                >
                  Voltar à palavra do dia
                </button>
              </div>
            </div>
          ) : onlineResult && !onlineResult.found ? (
            <div className="mx-auto max-w-2xl border-t border-b border-stone-200 py-10 dark:border-slate-800">
              <p className="text-xs tracking-widest uppercase text-stone-500 dark:text-slate-400">
                Sem resultado exato
              </p>
              <h2 className="mt-2 font-serif-wiki text-3xl font-semibold text-stone-900 dark:text-slate-100">
                &ldquo;{onlineResult.word}&rdquo;
              </h2>
              <p className="mt-2 text-sm leading-relaxed text-stone-600 dark:text-slate-400">
                Não encontramos este verbete exato no acervo local nem na base online do Dicionário Aberto. Confira a grafia (incluindo plural ou infinitivo verbal) ou explore os verbetes do índice lateral.
              </p>
              <button
                type="button"
                onClick={() => selectWord(wordOfTheDay.word)}
                className="mt-5 rounded-md border border-stone-300 px-3.5 py-2 text-xs font-medium text-stone-700 transition-colors hover:bg-stone-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
              >
                Abrir palavra do dia ({wordOfTheDay.word})
              </button>
            </div>
          ) : displayedEntry ? (
            <article className="mx-auto max-w-2xl">
              {/* Quiet typographic kicker */}
              <div className="flex flex-wrap items-center gap-2 text-xs text-stone-500 dark:text-slate-400">
                <span>
                  {displayedEntry.source === 'dicionario-aberto'
                    ? 'Dicionário Aberto (online)'
                    : CATEGORY_LABELS[displayedEntry.category]}
                </span>
                {displayedEntry.word === wordOfTheDay.word && displayedEntry.source !== 'dicionario-aberto' && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span>Palavra do dia</span>
                  </>
                )}
                {displayedEntry.source !== 'dicionario-aberto' && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span>{displayedEntry.stress}</span>
                  </>
                )}
              </div>

              {/* Headword */}
              <div className="mt-2 flex flex-wrap items-baseline justify-between gap-4 border-b border-stone-300 pb-5 dark:border-slate-800">
                <div>
                  <h2
                    className="font-serif-wiki font-semibold tracking-tight text-stone-950 dark:text-slate-50"
                    style={{
                      fontSize: `clamp(2rem, 4vw, ${2.9 * fontScale}rem)`,
                      lineHeight: 1.12,
                      textWrap: 'balance',
                    }}
                  >
                    {displayedEntry.word}
                  </h2>
                  <div className="mt-2.5 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-sm text-stone-600 dark:text-slate-400">
                    {displayedEntry.source !== 'dicionario-aberto' && (
                      <>
                        <span className="font-serif-wiki italic">{displayedEntry.syllables}</span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono-wiki text-[11px] tabular-nums text-stone-500 dark:text-slate-400">
                          {getSyllableCount(displayedEntry)} síl. · {getLetterCount(displayedEntry.word)} letras
                        </span>
                      </>
                    )}
                    {displayedEntry.ipa && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono-wiki text-xs tracking-wide text-stone-500 dark:text-slate-400">
                          {displayedEntry.ipa}
                        </span>
                      </>
                    )}
                    <span aria-hidden="true">·</span>
                    <span>{displayedEntry.partOfSpeech}</span>
                  </div>
                </div>

                {/* Clean action toolbar */}
                <div className="flex flex-wrap items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() => handleSpeak(displayedEntry.word)}
                    title="Ouvir pronúncia"
                    aria-label="Ouvir pronúncia"
                    className={`flex h-9 w-9 items-center justify-center rounded-md border border-transparent transition-colors hover:bg-stone-200/70 dark:hover:bg-slate-800 ${
                      speaking
                        ? 'text-amber-700 dark:text-amber-400'
                        : 'text-stone-600 dark:text-slate-300'
                    }`}
                  >
                    <Volume2 className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => toggleFavorite(displayedEntry.word)}
                    title={activeIsFavorite ? 'Remover dos favoritos' : 'Salvar nos favoritos'}
                    aria-label={activeIsFavorite ? 'Remover dos favoritos' : 'Salvar nos favoritos'}
                    className="flex h-9 w-9 items-center justify-center rounded-md transition-colors hover:bg-stone-200/70 dark:hover:bg-slate-800"
                  >
                    <Star
                      className={`h-4 w-4 ${
                        activeIsFavorite
                          ? 'fill-amber-500 text-amber-500'
                          : 'text-stone-600 dark:text-slate-300'
                      }`}
                    />
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleCopy('text')}
                    title="Copiar verbete"
                    aria-label="Copiar verbete"
                    className="flex h-9 items-center gap-1 rounded-md px-2 text-xs font-medium text-stone-600 transition-colors hover:bg-stone-200/70 dark:text-slate-300 dark:hover:bg-slate-800"
                  >
                    {copiedMode === 'text' ? (
                      <Check className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                    ) : (
                      <Copy className="h-3.5 w-3.5" />
                    )}
                    <span className="hidden sm:inline">Copiar</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleCopy('wiki')}
                    title="Copiar em formato wikitext"
                    aria-label="Copiar em formato wikitext"
                    className="flex h-9 items-center gap-1 rounded-md px-2 text-xs font-medium text-stone-600 transition-colors hover:bg-stone-200/70 dark:text-slate-300 dark:hover:bg-slate-800"
                  >
                    {copiedMode === 'wiki' ? (
                      <Check className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                    ) : (
                      <FileCode2 className="h-3.5 w-3.5" />
                    )}
                    <span className="hidden sm:inline">Wikitext</span>
                  </button>
                  <div className="ml-1 flex items-center border-l border-stone-300 pl-2 dark:border-slate-700">
                    <button
                      type="button"
                      onClick={() => setFontScale((s) => Math.max(0.88, Number((s - 0.1).toFixed(2))))}
                      title="Diminuir fonte"
                      aria-label="Diminuir fonte"
                      className="rounded px-1.5 py-1 text-xs font-medium text-stone-600 hover:bg-stone-200/70 dark:text-slate-400 dark:hover:bg-slate-800"
                    >
                      A-
                    </button>
                    <button
                      type="button"
                      onClick={() => setFontScale((s) => Math.min(1.28, Number((s + 0.1).toFixed(2))))}
                      title="Aumentar fonte"
                      aria-label="Aumentar fonte"
                      className="rounded px-1.5 py-1 text-xs font-medium text-stone-600 hover:bg-stone-200/70 dark:text-slate-400 dark:hover:bg-slate-800"
                    >
                      A+
                    </button>
                  </div>
                </div>
              </div>

              {/* Numbered senses */}
              <section className="py-6" aria-label="Definições">
                <h3 className="text-xs font-medium tracking-wider uppercase text-stone-500 dark:text-slate-400">
                  Aceções e significados
                </h3>
                <ol className="mt-4 space-y-5">
                  {displayedEntry.definitions.map((sense, idx) => (
                    <li
                      key={`${displayedEntry.word}-${idx}`}
                      className="grid grid-cols-[1.75rem_1fr] gap-3"
                    >
                      <span className="font-mono-wiki pt-0.5 text-sm font-medium tabular-nums text-amber-800 dark:text-amber-400">
                        {idx + 1}.
                      </span>
                      <div className="space-y-1.5">
                        <p
                          className="font-serif-wiki leading-relaxed text-stone-900 dark:text-slate-100"
                          style={{ fontSize: `${1.05 * fontScale}rem` }}
                        >
                          {sense.register && (
                            <span className="mr-2 font-sans text-xs italic text-stone-500 dark:text-slate-400">
                              ({sense.register})
                            </span>
                          )}
                          {sense.meaning}
                        </p>
                        {sense.example && (
                          <p
                            className="font-serif-wiki italic leading-relaxed text-stone-600 dark:text-slate-400"
                            style={{ fontSize: `${0.95 * fontScale}rem` }}
                          >
                            &ldquo;{sense.example}&rdquo;
                          </p>
                        )}
                      </div>
                    </li>
                  ))}
                </ol>
              </section>

              {/* Additional meanings if online query returned multiple grammatical entries */}
              {onlineResult && onlineResult.entries.length > 1 && !activeLocalEntry && (
                <section className="border-t border-stone-200 py-5 dark:border-slate-800">
                  <h3 className="text-xs font-medium tracking-wider uppercase text-stone-500 dark:text-slate-400">
                    Outras entradas encontradas
                  </h3>
                  <div className="mt-3 space-y-4">
                    {onlineResult.entries.slice(1).map((extra, idx) => (
                      <div key={`${extra.word}-${idx}`} className="space-y-1">
                        <p className="text-xs text-stone-500 dark:text-slate-400">
                          {extra.word} · {extra.partOfSpeech}
                        </p>
                        {extra.definitions.map((d, dIdx) => (
                          <p key={dIdx} className="font-serif-wiki text-sm leading-relaxed text-stone-800 dark:text-slate-200">
                            {dIdx + 1}. {d.meaning}
                          </p>
                        ))}
                      </div>
                    ))}
                  </div>
                </section>
              )}

              {/* Definition metadata list (synonyms, antonyms, etymology, forms, editorial note) */}
              {(displayedEntry.synonyms.length > 0 ||
                displayedEntry.antonyms.length > 0 ||
                displayedEntry.etymology ||
                (displayedEntry.forms && displayedEntry.forms.length > 0) ||
                displayedEntry.note) && (
                <dl className="divide-y divide-stone-200 border-t border-b border-stone-200 dark:divide-slate-800 dark:border-slate-800">
                  {displayedEntry.synonyms.length > 0 && (
                    <div className="grid grid-cols-1 gap-2 py-4 sm:grid-cols-[9rem_1fr]">
                      <dt className="text-xs font-medium tracking-wider uppercase text-stone-500 dark:text-slate-400">
                        Sinônimos
                      </dt>
                      <dd className="flex flex-wrap gap-x-3 gap-y-1.5 font-serif-wiki text-sm text-stone-800 dark:text-slate-200">
                        {displayedEntry.synonyms.map((syn) => (
                          <button
                            key={syn}
                            type="button"
                            onClick={() => selectWord(syn)}
                            className="underline decoration-stone-300 underline-offset-4 transition-colors hover:text-amber-800 hover:decoration-amber-700 dark:decoration-slate-600 dark:hover:text-amber-300 dark:hover:decoration-amber-400"
                          >
                            {syn}
                          </button>
                        ))}
                      </dd>
                    </div>
                  )}

                  {displayedEntry.antonyms.length > 0 && (
                    <div className="grid grid-cols-1 gap-2 py-4 sm:grid-cols-[9rem_1fr]">
                      <dt className="text-xs font-medium tracking-wider uppercase text-stone-500 dark:text-slate-400">
                        Antônimos
                      </dt>
                      <dd className="flex flex-wrap gap-x-3 gap-y-1.5 font-serif-wiki text-sm text-stone-800 dark:text-slate-200">
                        {displayedEntry.antonyms.map((ant) => (
                          <button
                            key={ant}
                            type="button"
                            onClick={() => selectWord(ant)}
                            className="underline decoration-stone-300 underline-offset-4 transition-colors hover:text-amber-800 hover:decoration-amber-700 dark:decoration-slate-600 dark:hover:text-amber-300 dark:hover:decoration-amber-400"
                          >
                            {ant}
                          </button>
                        ))}
                      </dd>
                    </div>
                  )}

                  {displayedEntry.wordFamily && displayedEntry.wordFamily.length > 0 && (
                    <div className="grid grid-cols-1 gap-2 py-4 sm:grid-cols-[9rem_1fr]">
                      <dt className="text-xs font-medium tracking-wider uppercase text-stone-500 dark:text-slate-400">
                        Família lexical
                      </dt>
                      <dd className="flex flex-wrap gap-x-3 gap-y-1.5 font-serif-wiki text-sm text-stone-800 dark:text-slate-200">
                        {displayedEntry.wordFamily.map((cognate) => (
                          <button
                            key={cognate}
                            type="button"
                            onClick={() => selectWord(cognate)}
                            className="underline decoration-stone-300 underline-offset-4 transition-colors hover:text-amber-800 hover:decoration-amber-700 dark:decoration-slate-600 dark:hover:text-amber-300 dark:hover:decoration-amber-400"
                          >
                            {cognate}
                          </button>
                        ))}
                      </dd>
                    </div>
                  )}

                  {displayedEntry.collocations && displayedEntry.collocations.length > 0 && (
                    <div className="grid grid-cols-1 gap-2 py-4 sm:grid-cols-[9rem_1fr]">
                      <dt className="text-xs font-medium tracking-wider uppercase text-stone-500 dark:text-slate-400">
                        Expressões
                      </dt>
                      <dd className="font-serif-wiki text-sm italic text-stone-700 dark:text-slate-300">
                        {displayedEntry.collocations.join(' · ')}
                      </dd>
                    </div>
                  )}

                  {(displayedEntry.english || displayedEntry.spanish) && (
                    <div className="grid grid-cols-1 gap-2 py-4 sm:grid-cols-[9rem_1fr]">
                      <dt className="text-xs font-medium tracking-wider uppercase text-stone-500 dark:text-slate-400">
                        Traduções
                      </dt>
                      <dd className="text-sm text-stone-700 dark:text-slate-300">
                        {[
                          displayedEntry.english ? `Inglês: ${displayedEntry.english}` : '',
                          displayedEntry.spanish ? `Espanhol: ${displayedEntry.spanish}` : '',
                        ]
                          .filter(Boolean)
                          .join(' · ')}
                      </dd>
                    </div>
                  )}

                  {displayedEntry.forms && displayedEntry.forms.length > 0 && (
                    <div className="grid grid-cols-1 gap-2 py-4 sm:grid-cols-[9rem_1fr]">
                      <dt className="text-xs font-medium tracking-wider uppercase text-stone-500 dark:text-slate-400">
                        Flexões
                      </dt>
                      <dd className="text-sm text-stone-700 dark:text-slate-300">
                        {displayedEntry.forms.join(' · ')}
                      </dd>
                    </div>
                  )}

                  {displayedEntry.regency && (
                    <div className="grid grid-cols-1 gap-2 py-4 sm:grid-cols-[9rem_1fr]">
                      <dt className="text-xs font-medium tracking-wider uppercase text-stone-500 dark:text-slate-400">
                        Regência
                      </dt>
                      <dd className="text-sm leading-relaxed text-stone-700 dark:text-slate-300">
                        {displayedEntry.regency}
                      </dd>
                    </div>
                  )}

                  {displayedEntry.orthographyTip && (
                    <div className="grid grid-cols-1 gap-2 py-4 sm:grid-cols-[9rem_1fr]">
                      <dt className="text-xs font-medium tracking-wider uppercase text-stone-500 dark:text-slate-400">
                        Ortografia
                      </dt>
                      <dd className="text-sm leading-relaxed text-stone-700 dark:text-slate-300">
                        {displayedEntry.orthographyTip}
                      </dd>
                    </div>
                  )}

                  {displayedEntry.etymology && (
                    <div className="grid grid-cols-1 gap-2 py-4 sm:grid-cols-[9rem_1fr]">
                      <dt className="text-xs font-medium tracking-wider uppercase text-stone-500 dark:text-slate-400">
                        Etimologia
                      </dt>
                      <dd className="font-serif-wiki text-sm leading-relaxed text-stone-700 dark:text-slate-300">
                        {displayedEntry.etymology}
                      </dd>
                    </div>
                  )}

                  {displayedEntry.note && (
                    <div className="grid grid-cols-1 gap-2 py-4 sm:grid-cols-[9rem_1fr]">
                      <dt className="text-xs font-medium tracking-wider uppercase text-stone-500 dark:text-slate-400">
                        Nota de uso
                      </dt>
                      <dd className="text-sm leading-relaxed text-stone-600 dark:text-slate-400">
                        {displayedEntry.note}
                      </dd>
                    </div>
                  )}
                </dl>
              )}

              {/* Subtle cross-check button to compare with Dicionário Aberto online */}
              <div className="mt-6 flex flex-wrap items-center justify-between gap-3 text-xs text-stone-500 dark:text-slate-400">
                <span>
                  {displayedEntry.source === 'dicionario-aberto'
                    ? 'Fonte: Dicionário Aberto (consulta online).'
                    : `Acervo local · ${SORTED_DICTIONARY_ENTRIES.length} verbetes comentados`}
                </span>
                {displayedEntry.source !== 'dicionario-aberto' && (
                  <button
                    type="button"
                    onClick={() => void lookupOnline(displayedEntry.word)}
                    className="inline-flex items-center gap-1.5 text-stone-600 underline decoration-stone-300 underline-offset-4 transition-colors hover:text-stone-950 dark:text-slate-300 dark:decoration-slate-600 dark:hover:text-amber-300"
                  >
                    <Globe className="h-3.5 w-3.5" />
                    <span>Ampliar no Dicionário Aberto</span>
                  </button>
                )}
              </div>
            </article>
          ) : null}
        </main>
      </div>
    </div>
  );
}
