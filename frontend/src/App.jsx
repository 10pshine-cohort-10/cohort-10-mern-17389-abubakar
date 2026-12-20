import React, { Suspense, lazy, useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity as ActivityIcon,
  ArrowUpRight,
  Check,
  ChevronDown,
  FileText,
  Hash,
  LayoutGrid,
  Lightbulb,
  LoaderCircle,
  LogOut,
  MoreHorizontal,
  Pin,
  Plus,
  Search,
  Sparkles,
  StickyNote,
  Tag,
  Trash2,
  UserRound,
  X,
} from 'lucide-react';
import { createPortal } from 'react-dom';
import ActivityPage from './ActivityPage.jsx';
import { notesApi } from './api.js';
import AuthPage from './AuthPage.jsx';
import { AuthProvider, useAuth } from './AuthContext.jsx';
import ErrorMessage from './ErrorMessage.jsx';
import ProfilePage from './ProfilePage.jsx';
import { createNoteWriteQueue } from './noteWriteQueue.js';
import { plainTextToHtml, richTextToPlainText } from './noteContent.js';

const RichTextEditor = lazy(() => import('./RichTextEditor.jsx'));

const dateFormatter = new Intl.DateTimeFormat('en', {
  month: 'short',
  day: 'numeric',
  year: 'numeric',
});

function formatDate(date) {
  return dateFormatter.format(new Date(date));
}

function NoteEditor({ note, sessionId, onClose, onSave, saving, error }) {
  const [title, setTitle] = useState(note?.title || '');
  const contentRef = useRef(note?.contentFormat === 'html'
    ? note.content
    : plainTextToHtml(note?.content || ''));
  const [tags, setTags] = useState(note?.tags?.join(', ') || '');
  const [isPinned, setIsPinned] = useState(note?.isPinned || false);
  const dialogRef = useRef(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    const dialog = dialogRef.current;
    const focusableSelector = 'a[href], button:not([disabled]), input:not([disabled]), textarea:not([disabled]), select:not([disabled]), [contenteditable="true"], [tabindex]:not([tabindex="-1"])';
    dialog.querySelector('#note-title')?.focus();

    function trapFocus(event) {
      if (event.key === 'Escape') {
        event.preventDefault();
        onCloseRef.current();
        return;
      }

      if (event.key !== 'Tab') return;

      const focusable = [...dialog.querySelectorAll(focusableSelector)];
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (!first) {
        event.preventDefault();
        dialog.focus();
      } else if (event.shiftKey && (document.activeElement === first || !dialog.contains(document.activeElement))) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && (document.activeElement === last || !dialog.contains(document.activeElement))) {
        event.preventDefault();
        first.focus();
      }
    }

    document.addEventListener('keydown', trapFocus);
    return () => document.removeEventListener('keydown', trapFocus);
  }, []);

  function handleSubmit(event) {
    event.preventDefault();
    onSave({
      title: title.trim(),
      content: contentRef.current,
      contentFormat: 'html',
      tags: tags.split(',').map((tag) => tag.trim()).filter(Boolean),
      isPinned,
    }, sessionId);
  }

  return (
    <div className="dialog-backdrop" onMouseDown={(event) => {
      if (event.target === event.currentTarget) onClose();
    }}>
      <section className="editor" ref={dialogRef} role="dialog" aria-modal="true" aria-label={note ? 'Edit note' : 'Create note'} tabIndex="-1">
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
          <span id="note-content-label" className="sr-only">Note content</span>
          <Suspense fallback={<div className="rich-text-loading" role="status">Loading editor…</div>}>
            <RichTextEditor
              initialContent={contentRef.current}
              onChange={(value) => { contentRef.current = value; }}
              disabled={saving}
            />
          </Suspense>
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
  const noteText = note.contentFormat === 'html'
    ? richTextToPlainText(note.content || '')
    : note.content?.trim();
  const excerpt = noteText || 'Nothing here yet. Add a few words to remember this note.';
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

function AuthenticationGate() {
  const {
    user,
    status,
    error,
    retry,
    logout,
    notice,
    clearNotice,
    updateAuthenticatedUser,
  } = useAuth();

  if (status === 'loading') {
    return <main className="auth-screen"><p className="auth-loading" role="status">Checking your session…</p></main>;
  }

  if (status === 'error') {
    return (
      <main className="auth-screen">
        <section className="auth-panel">
          <h1>Could not connect</h1>
          <ErrorMessage message={error} className="auth-error" onRetry={retry} />
        </section>
      </main>
    );
  }

  if (!user) {
    return <AuthPage />;
  }

  return (
    <NotesDashboard
      user={user}
      onLogout={logout}
      onProfileUpdated={updateAuthenticatedUser}
      authNotice={notice}
      clearAuthNotice={clearNotice}
    />
  );
}

function NotesDashboard({ user, onLogout, onProfileUpdated, authNotice, clearAuthNotice }) {
  const [notes, setNotes] = useState([]);
  const notesRef = useRef([]);
  const [loading, setLoading] = useState(true);
  const [notesLoaded, setNotesLoaded] = useState(false);
  const [pageError, setPageError] = useState('');
  const [actionNotice, setActionNotice] = useState('');
  const [editorError, setEditorError] = useState('');
  const [saving, setSaving] = useState(false);
  const [editorNote, setEditorNote] = useState(null);
  const [editorOpen, setEditorOpen] = useState(false);
  const [editorSessionId, setEditorSessionId] = useState(0);
  const [query, setQuery] = useState('');
  const [activeView, setActiveView] = useState('all');
  const [activeSection, setActiveSection] = useState('notes');
  const [activeTag, setActiveTag] = useState('');
  const editorSessionRef = useRef(0);
  const editorTriggerRef = useRef(null);
  const appShellRef = useRef(null);
  const mutationVersionRef = useRef(0);
  const loadRequestIdRef = useRef(0);
  const noteWriteQueueRef = useRef(null);
  if (!noteWriteQueueRef.current) {
    noteWriteQueueRef.current = createNoteWriteQueue();
  }

  function updateNotes(updater) {
    const nextNotes = typeof updater === 'function' ? updater(notesRef.current) : updater;
    notesRef.current = nextNotes;
    setNotes(nextNotes);
  }

  function sortNotes(notesToSort) {
    return [...notesToSort].sort(
      (a, b) => Number(b.isPinned) - Number(a.isPinned) || new Date(b.updatedAt) - new Date(a.updatedAt),
    );
  }

  async function updateNote(noteId, payloadOrFactory) {
    return noteWriteQueueRef.current(noteId, async () => {
      const currentNote = notesRef.current.find((note) => note._id === noteId);
      const payload = typeof payloadOrFactory === 'function'
        ? payloadOrFactory(currentNote)
        : payloadOrFactory;
      if (payload === null) return null;

      const data = await notesApi.update(noteId, payload);
      updateNotes((current) => sortNotes(current.map((note) => (
        note._id === noteId ? data.note : note
      ))));
      return data.note;
    });
  }

  useEffect(() => {
    if (appShellRef.current) appShellRef.current.inert = editorOpen;
    if (!editorOpen) {
      const trigger = editorTriggerRef.current;
      if (trigger?.isConnected) trigger.focus();
      editorTriggerRef.current = null;
    }
    return undefined;
  }, [editorOpen]);

  async function loadNotes() {
    const requestId = ++loadRequestIdRef.current;
    const mutationVersion = mutationVersionRef.current;
    setLoading(true);
    setPageError('');
    try {
      const data = await notesApi.list();
      if (requestId === loadRequestIdRef.current && mutationVersion === mutationVersionRef.current) {
        updateNotes(data.notes);
        setNotesLoaded(true);
      }
    } catch (error) {
      if (requestId === loadRequestIdRef.current && mutationVersion === mutationVersionRef.current) {
        setPageError(error.message);
      }
    } finally {
      if (requestId === loadRequestIdRef.current) setLoading(false);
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
      const noteContent = note.contentFormat === 'html'
        ? richTextToPlainText(note.content || '')
        : note.content;
      const searchable = `${note.title} ${noteContent} ${(note.tags || []).join(' ')}`.toLowerCase();
      return matchesView && matchesTag && (!normalizedQuery || searchable.includes(normalizedQuery));
    });
  }, [activeTag, activeView, notes, query]);

  function openEditor(note) {
    editorTriggerRef.current = document.activeElement;
    const sessionId = ++editorSessionRef.current;
    setEditorSessionId(sessionId);
    setEditorNote(note);
    setEditorError('');
    setSaving(false);
    setEditorOpen(true);
  }

  function openCreate() {
    if (!notesLoaded) return;
    openEditor(null);
  }

  function openEdit(note) {
    openEditor(note);
  }

  function closeEditor(sessionId) {
    if (sessionId !== undefined && sessionId !== editorSessionRef.current) return;
    editorSessionRef.current += 1;
    setEditorOpen(false);
    setEditorError('');
    setSaving(false);
  }

  async function saveNote(noteData, sessionId) {
    if (sessionId !== editorSessionRef.current) return;
    const noteBeingEdited = editorNote;
    mutationVersionRef.current += 1;
    setSaving(true);
    setPageError('');
    setActionNotice('');
    clearAuthNotice();
    setEditorError('');
    try {
      const data = noteBeingEdited
        ? await updateNote(noteBeingEdited._id, noteData)
        : await notesApi.create(noteData);
      if (!noteBeingEdited) {
        updateNotes((current) => sortNotes([data.note, ...current]));
      }
      setActionNotice(noteBeingEdited ? 'Note saved successfully.' : 'Note created successfully.');
      if (sessionId === editorSessionRef.current) closeEditor(sessionId);
    } catch (error) {
      if (sessionId === editorSessionRef.current) setEditorError(error.message);
    } finally {
      mutationVersionRef.current += 1;
      if (sessionId === editorSessionRef.current) setSaving(false);
    }
  }

  async function togglePin(note) {
    mutationVersionRef.current += 1;
    setPageError('');
    setActionNotice('');
    clearAuthNotice();
    try {
      const updatedNote = await updateNote(note._id, (currentNote) => (
        currentNote ? { isPinned: !currentNote.isPinned } : null
      ));
      if (updatedNote) setActionNotice(updatedNote.isPinned ? 'Note pinned.' : 'Note unpinned.');
    } catch (error) {
      setPageError(error.message);
    } finally {
      mutationVersionRef.current += 1;
    }
  }

  async function deleteNote(note) {
    if (!window.confirm(`Delete “${note.title}”? This cannot be undone.`)) return;
    mutationVersionRef.current += 1;
    setPageError('');
    setActionNotice('');
    clearAuthNotice();
    try {
      await noteWriteQueueRef.current(note._id, async () => {
        await notesApi.remove(note._id);
        updateNotes((current) => current.filter((item) => item._id !== note._id));
      });
      setActionNotice('Note deleted successfully.');
    } catch (error) {
      setPageError(error.message);
    } finally {
      mutationVersionRef.current += 1;
    }
  }

  function chooseView(view) {
    setActiveView(view);
    setActiveTag('');
  }

  function chooseTag(tag) {
    setActiveView('all');
    setActiveTag(tag);
  }

  async function handleLogout() {
    setPageError('');
    setActionNotice('');
    try {
      await onLogout();
    } catch (error) {
      setPageError(error.message);
    }
  }

  return (
    <div className="app-shell" ref={appShellRef} aria-hidden={editorOpen}>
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
          <button className={`nav-item${activeSection === 'notes' && activeView === 'all' && !activeTag ? ' active' : ''}`} onClick={() => { setActiveSection('notes'); chooseView('all'); }} aria-label="All notes">
            <LayoutGrid size={17} /><span>All notes</span><span className="nav-count">{notes.length}</span>
          </button>
          <button className={`nav-item${activeSection === 'notes' && activeView === 'pinned' ? ' active' : ''}`} onClick={() => { setActiveSection('notes'); chooseView('pinned'); }} aria-label="Pinned">
            <Pin size={17} /><span>Pinned</span><span className="nav-count">{notes.filter((note) => note.isPinned).length}</span>
          </button>
          <button className={`nav-item${activeSection === 'activity' ? ' active' : ''}`} onClick={() => setActiveSection('activity')} aria-label="Activity">
            <ActivityIcon size={17} /><span>Activity</span>
          </button>
          <button className={`nav-item${activeSection === 'profile' ? ' active' : ''}`} onClick={() => setActiveSection('profile')} aria-label="Profile">
            <UserRound size={17} /><span>Profile</span>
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
              onClick={() => chooseTag(activeTag === tag ? '' : tag)}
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
            <div className="profile-avatar">{user.email.charAt(0).toUpperCase()}</div>
            <div className="profile-copy"><strong>{user.name || user.email}</strong><span>{user.email}</span></div>
            <MoreHorizontal size={18} />
          </div>
        </div>
      </aside>

      <main className="main-content">
        <header className="topbar">
          <div className="breadcrumb"><span>Workspace</span><span className="crumb-slash">/</span><strong>{activeSection === 'activity' ? 'Activity' : activeSection === 'profile' ? 'Profile' : activeTag || (activeView === 'pinned' ? 'Pinned notes' : 'All notes')}</strong></div>
          <div className="topbar-actions">
            {activeSection === 'notes' && (
              <div className="search-box">
                <Search size={16} />
                <input aria-label="Search notes" placeholder="Search anything..." value={query} onChange={(event) => setQuery(event.target.value)} />
                <kbd>⌘ K</kbd>
              </div>
            )}
            <button className="button button-quiet logout-button" type="button" onClick={handleLogout} aria-label="Log out">
              <LogOut size={15} /><span>Log out</span>
            </button>
            {activeSection === 'notes' && (
              <button className="button button-primary new-note-button" onClick={openCreate} disabled={!notesLoaded}><Plus size={16} /> New note</button>
            )}
          </div>
        </header>

        <div className="content-wrap">
          {activeSection === 'activity' ? <ActivityPage /> : activeSection === 'profile' ? (
            <ProfilePage user={user} onProfileUpdated={onProfileUpdated} />
          ) : (
            <>
              {(authNotice || actionNotice) && (
                <div className="success-banner" role="status">
                  <span>{actionNotice || authNotice}</span>
                  <button
                    className="icon-button"
                    type="button"
                    onClick={() => {
                      if (actionNotice) setActionNotice('');
                      else clearAuthNotice();
                    }}
                    aria-label="Dismiss message"
                  >
                    <X size={15} />
                  </button>
                </div>
              )}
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
                <div className="section-tools">
                  <select className="mobile-tag-filter" aria-label="Filter notes by tag" value={activeTag} onChange={(event) => chooseTag(event.target.value)}>
                    <option value="">All tags</option>
                    {allTags.map((tag) => <option key={tag} value={tag}>{tag}</option>)}
                  </select>
                  <button className="sort-button" type="button" disabled><span>Recently updated</span><ChevronDown size={15} /></button>
                </div>
              </div>

              <ErrorMessage message={pageError} className="error-banner" onRetry={loadNotes} />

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
            </>
          )}
        </div>
      </main>
      {editorOpen && createPortal(
        <NoteEditor
          key={editorSessionId}
          note={editorNote}
          sessionId={editorSessionId}
          onClose={() => closeEditor(editorSessionId)}
          onSave={saveNote}
          saving={saving}
          error={editorError}
        />,
        document.body,
      )}
    </div>
  );
}

export default function App() {
  return (
    <AuthProvider>
      <AuthenticationGate />
    </AuthProvider>
  );
}
