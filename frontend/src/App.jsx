import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowUpRight,
  Check,
  ChevronDown,
  FileText,
  Hash,
  LayoutGrid,
  Lightbulb,
  LoaderCircle,
  MoreHorizontal,
  Pin,
  Plus,
  Search,
  Sparkles,
  StickyNote,
  Tag,
  Trash2,
  X,
} from 'lucide-react';
import { notesApi } from './api.js';

const dateFormatter = new Intl.DateTimeFormat('en', {
  month: 'short',
  day: 'numeric',
  year: 'numeric',
});

function formatDate(date) {
  return dateFormatter.format(new Date(date));
}

function NoteEditor({ note, onClose, onSave, saving, error }) {
  const [title, setTitle] = useState(note?.title || '');
  const [content, setContent] = useState(note?.content || '');
  const [tags, setTags] = useState(note?.tags?.join(', ') || '');
  const [isPinned, setIsPinned] = useState(note?.isPinned || false);

  function handleSubmit(event) {
    event.preventDefault();
    onSave({
      title: title.trim(),
      content: content.trim(),
      tags: tags.split(',').map((tag) => tag.trim()).filter(Boolean),
      isPinned,
    });
  }

  return (
    <div className="dialog-backdrop" onMouseDown={(event) => {
      if (event.target === event.currentTarget) onClose();
    }}>
      <section className="editor" role="dialog" aria-modal="true" aria-labelledby="editor-title">
        <div className="editor-topline">
          <div className="editor-label"><span className="status-dot" /> PRIVATE NOTE</div>
          <button className="icon-button" type="button" onClick={onClose} aria-label="Close editor">
            <X size={18} />
          </button>
        </div>
        <form onSubmit={handleSubmit}>
          <label className="sr-only" htmlFor="note-title">Title</label>
          <input
            id="note-title"
            className="title-input"
            value={title}
            onChange={(event) => setTitle(event.target.value)}
            placeholder="Give this note a title"
            maxLength={120}
            required
            autoFocus
          />
          <label className="sr-only" htmlFor="note-content">Note content</label>
          <textarea
            id="note-content"
            className="content-input"
            value={content}
            onChange={(event) => setContent(event.target.value)}
            placeholder="Start writing…"
            maxLength={10000}
            rows={9}
          />
          <label className="field-label" htmlFor="note-tags">TAGS <span>Separate with commas</span></label>
          <div className="tag-input-wrap">
            <Tag size={15} />
            <input
              id="note-tags"
              value={tags}
              onChange={(event) => setTags(event.target.value)}
              placeholder="work, ideas, reading"
              maxLength={220}
            />
          </div>
          <div className="editor-footer">
            <button
              className={`pin-toggle${isPinned ? ' selected' : ''}`}
              type="button"
              onClick={() => setIsPinned((value) => !value)}
            >
              <Pin size={15} /> {isPinned ? 'Pinned' : 'Pin note'}
            </button>
            <div className="editor-actions">
              <button className="button button-quiet" type="button" onClick={onClose}>Cancel</button>
              <button className="button button-primary" type="submit" disabled={saving || !title.trim()}>
                {saving ? <LoaderCircle className="spin" size={16} /> : <Check size={16} />}
                {note ? 'Save changes' : 'Save note'}
              </button>
            </div>
          </div>
          {error && <p className="form-error" role="alert">{error}</p>}
        </form>
      </section>
    </div>
  );
}

function NoteCard({ note, onEdit, onDelete, onPin }) {
  const excerpt = note.content?.trim() || 'Nothing here yet. Add a few words to remember this note.';
  return (
    <article className={`note-card${note.isPinned ? ' is-pinned' : ''}`}>
      <div className="note-card-top">
        <span className="note-type"><StickyNote size={14} /> NOTE</span>
        <div className="card-actions">
          <button
            type="button"
            className={`icon-button pin-action${note.isPinned ? ' selected' : ''}`}
            onClick={() => onPin(note)}
            aria-label={note.isPinned ? 'Unpin note' : 'Pin note'}
            title={note.isPinned ? 'Unpin note' : 'Pin note'}
          >
            <Pin size={15} />
          </button>
          <button type="button" className="icon-button" onClick={() => onEdit(note)} aria-label="Edit note">
            <MoreHorizontal size={18} />
          </button>
        </div>
      </div>
      <button type="button" className="note-content-button" onClick={() => onEdit(note)}>
        <h2>{note.title}</h2>
        <p>{excerpt}</p>
      </button>
      <div className="note-card-bottom">
        <div className="tag-list">
          {note.tags?.length ? note.tags.slice(0, 3).map((tag) => (
            <span className="tag-pill" key={tag}><Hash size={11} />{tag}</span>
          )) : <span className="untagged">No tags</span>}
        </div>
        <div className="note-meta">
          <time dateTime={note.updatedAt}>{formatDate(note.updatedAt)}</time>
          <button type="button" className="icon-button delete-action" onClick={() => onDelete(note)} aria-label={`Delete ${note.title}`}>
            <Trash2 size={14} />
          </button>
        </div>
      </div>
    </article>
  );
}

function EmptyState({ query, onCreate }) {
  return (
    <div className="empty-state">
      <div className="empty-art"><FileText size={28} strokeWidth={1.5} /></div>
      <h2>{query ? 'No notes found' : 'A little room for your next big idea.'}</h2>
      <p>{query ? 'Try another search or clear the search field.' : 'Capture a thought before it slips away.'}</p>
      {!query && <button className="button button-primary" type="button" onClick={onCreate}><Plus size={16} /> Create your first note</button>}
    </div>
  );
}

export default function App() {
  const [notes, setNotes] = useState([]);
  const [loading, setLoading] = useState(true);
  const [pageError, setPageError] = useState('');
  const [editorError, setEditorError] = useState('');
  const [saving, setSaving] = useState(false);
  const [editorNote, setEditorNote] = useState(null);
  const [editorOpen, setEditorOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [activeView, setActiveView] = useState('all');
  const [activeTag, setActiveTag] = useState('');

  async function loadNotes() {
    setLoading(true);
    setPageError('');
    try {
      const data = await notesApi.list();
      setNotes(data.notes);
    } catch (error) {
      setPageError(error.message);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadNotes();
  }, []);

  const allTags = useMemo(
    () => [...new Set(notes.flatMap((note) => note.tags || []))].sort((a, b) => a.localeCompare(b)),
    [notes],
  );

  const visibleNotes = useMemo(() => {
    const normalizedQuery = query.trim().toLowerCase();
    return notes.filter((note) => {
      const matchesView = activeView !== 'pinned' || note.isPinned;
      const matchesTag = !activeTag || note.tags?.includes(activeTag);
      const searchable = `${note.title} ${note.content} ${(note.tags || []).join(' ')}`.toLowerCase();
      return matchesView && matchesTag && (!normalizedQuery || searchable.includes(normalizedQuery));
    });
  }, [activeTag, activeView, notes, query]);

  function openCreate() {
    setEditorNote(null);
    setEditorError('');
    setEditorOpen(true);
  }

  function openEdit(note) {
    setEditorNote(note);
    setEditorError('');
    setEditorOpen(true);
  }

  async function saveNote(noteData) {
    setSaving(true);
    setEditorError('');
    try {
      const data = editorNote
        ? await notesApi.update(editorNote._id, noteData)
        : await notesApi.create(noteData);
      setNotes((current) => {
        const next = editorNote
          ? current.map((note) => note._id === data.note._id ? data.note : note)
          : [data.note, ...current];
        return next.sort((a, b) => Number(b.isPinned) - Number(a.isPinned) || new Date(b.updatedAt) - new Date(a.updatedAt));
      });
      setEditorOpen(false);
    } catch (error) {
      setEditorError(error.message);
    } finally {
      setSaving(false);
    }
  }

  async function togglePin(note) {
    try {
      const data = await notesApi.update(note._id, { isPinned: !note.isPinned });
      setNotes((current) => current.map((item) => item._id === note._id ? data.note : item)
        .sort((a, b) => Number(b.isPinned) - Number(a.isPinned) || new Date(b.updatedAt) - new Date(a.updatedAt)));
    } catch (error) {
      setPageError(error.message);
    }
  }

  async function deleteNote(note) {
    if (!window.confirm(`Delete “${note.title}”? This cannot be undone.`)) return;
    try {
      await notesApi.remove(note._id);
      setNotes((current) => current.filter((item) => item._id !== note._id));
    } catch (error) {
      setPageError(error.message);
    }
  }

  function chooseView(view) {
    setActiveView(view);
    setActiveTag('');
  }

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <a className="brand" href="#" aria-label="Memo home">
          <span className="brand-mark"><span /></span>
          <span>Memo<span className="brand-period">.</span></span>
        </a>
        <div className="workspace-picker">
          <div className="workspace-avatar">S</div>
          <div className="workspace-copy"><strong>Local workspace</strong><span>Personal space</span></div>
          <ChevronDown size={15} />
        </div>
        <div className="sidebar-label">WORKSPACE</div>
        <nav className="main-nav" aria-label="Workspace">
          <button className={`nav-item${activeView === 'all' && !activeTag ? ' active' : ''}`} onClick={() => chooseView('all')}>
            <LayoutGrid size={17} /><span>All notes</span><span className="nav-count">{notes.length}</span>
          </button>
          <button className={`nav-item${activeView === 'pinned' ? ' active' : ''}`} onClick={() => chooseView('pinned')}>
            <Pin size={17} /><span>Pinned</span><span className="nav-count">{notes.filter((note) => note.isPinned).length}</span>
          </button>
        </nav>
        <div className="sidebar-section-heading">
          <span className="sidebar-label">YOUR TAGS</span>
          <Tag size={14} />
        </div>
        <div className="tag-nav">
          {allTags.length ? allTags.map((tag) => (
            <button
              key={tag}
              className={`tag-nav-item${activeTag === tag ? ' active' : ''}`}
              onClick={() => { setActiveView('all'); setActiveTag(activeTag === tag ? '' : tag); }}
            >
              <span className="tag-color" /><span>{tag}</span>
            </button>
          )) : <p className="tags-hint">Tags you add to notes will show up here.</p>}
        </div>
        <div className="sidebar-bottom">
          <div className="tip-card">
            <div className="tip-icon"><Lightbulb size={15} /></div>
            <strong>Keep it simple</strong>
            <p>A good note is one you can find when you need it.</p>
            <ArrowUpRight size={14} className="tip-arrow" />
          </div>
          <div className="profile-row">
            <div className="profile-avatar">A</div>
            <div className="profile-copy"><strong>Guest</strong><span>Local demo</span></div>
            <MoreHorizontal size={18} />
          </div>
        </div>
      </aside>

      <main className="main-content">
        <header className="topbar">
          <div className="breadcrumb"><span>Workspace</span><span className="crumb-slash">/</span><strong>{activeTag || (activeView === 'pinned' ? 'Pinned notes' : 'All notes')}</strong></div>
          <div className="topbar-actions">
            <div className="search-box">
              <Search size={16} />
              <input aria-label="Search notes" placeholder="Search anything..." value={query} onChange={(event) => setQuery(event.target.value)} />
              <kbd>⌘ K</kbd>
            </div>
            <button className="button button-primary new-note-button" onClick={openCreate}><Plus size={16} /> New note</button>
          </div>
        </header>

        <div className="content-wrap">
          <section className="welcome-row">
            <div>
              <div className="eyebrow"><Sparkles size={13} /> YOUR PERSONAL SPACE</div>
              <h1>{activeTag ? `#${activeTag}` : activeView === 'pinned' ? 'Pinned notes' : 'Your ideas, organized.'}</h1>
              <p className="welcome-copy">
                {activeView === 'pinned' ? 'The thoughts you want to keep close.' : 'A quiet place for everything on your mind.'}
                <span className="welcome-date"> Today is {dateFormatter.format(new Date())}.</span>
              </p>
            </div>
            <div className="note-summary">
              <div className="summary-icon"><StickyNote size={17} /></div>
              <div><strong>{notes.length}</strong><span>{notes.length === 1 ? 'note captured' : 'notes captured'}</span></div>
              <span className="summary-divider" />
              <div><strong>{notes.filter((note) => note.isPinned).length}</strong><span>pinned</span></div>
            </div>
          </section>

          <div className="section-heading">
            <div><h2>{query ? 'Search results' : activeView === 'pinned' ? 'Your pinned notes' : 'Recent notes'}</h2><span className="result-count">{visibleNotes.length}</span></div>
            <button className="sort-button" type="button" disabled><span>Recently updated</span><ChevronDown size={15} /></button>
          </div>

          {pageError && (
            <div className="error-banner" role="alert">
              <span>{pageError}</span>
              <button className="button button-quiet" type="button" onClick={loadNotes}>Try again</button>
            </div>
          )}

          {loading ? (
            <div className="notes-grid" aria-label="Loading notes">
              {[1, 2, 3].map((item) => <div className="note-skeleton" key={item}><span /><span /><span /></div>)}
            </div>
          ) : visibleNotes.length ? (
            <div className="notes-grid">
              <button type="button" className="create-card" onClick={openCreate}>
                <span className="create-card-icon"><Plus size={20} /></span>
                <strong>Create a new note</strong>
                <span>Capture a thought while it's fresh.</span>
              </button>
              {visibleNotes.map((note) => (
                <NoteCard key={note._id} note={note} onEdit={openEdit} onDelete={deleteNote} onPin={togglePin} />
              ))}
            </div>
          ) : (
            <EmptyState query={query || activeTag || activeView === 'pinned' ? 'filtered' : ''} onCreate={openCreate} />
          )}

          <footer className="content-footer">
            <span><span className="footer-dot" /> All changes saved</span>
            <span>Made for clearer thinking <span className="footer-heart">✳</span></span>
          </footer>
        </div>
      </main>

      {editorOpen && (
        <NoteEditor
          key={editorNote?._id || 'new-note'}
          note={editorNote}
          onClose={() => setEditorOpen(false)}
          onSave={saveNote}
          saving={saving}
          error={editorError}
        />
      )}
    </div>
  );
}
