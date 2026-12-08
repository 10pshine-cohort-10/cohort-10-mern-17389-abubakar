import React, { useEffect, useState } from 'react';
import { EditorContent, useEditor } from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import Underline from '@tiptap/extension-underline';
import Link from '@tiptap/extension-link';
import TextAlign from '@tiptap/extension-text-align';
import {
  AlignCenter,
  AlignJustify,
  AlignLeft,
  AlignRight,
  Bold,
  Heading1,
  Heading2,
  Heading3,
  Italic,
  Link2,
  List,
  ListOrdered,
  Underline as UnderlineIcon,
} from 'lucide-react';
import { normalizeLinkUrl } from './noteContent.js';

const extensions = [
  StarterKit.configure({
    heading: { levels: [1, 2, 3] },
    link: false,
    underline: false,
  }),
  Underline,
  Link.configure({
    openOnClick: false,
    autolink: false,
    defaultProtocol: 'https',
    protocols: ['http', 'https', 'mailto'],
    HTMLAttributes: { rel: 'noopener noreferrer nofollow' },
    isAllowedUri: (url, { defaultValidate }) => (
      defaultValidate(url) && /^(https?:\/\/|mailto:)/i.test(url)
    ),
  }),
  TextAlign.configure({
    types: ['heading', 'paragraph'],
    alignments: ['left', 'center', 'right', 'justify'],
  }),
];

function ToolbarButton({ label, active = false, disabled, onClick, children }) {
  return (
    <button
      type="button"
      className="rich-text-tool"
      aria-label={label}
      aria-pressed={active}
      title={label}
      disabled={disabled}
      onMouseDown={(event) => event.preventDefault()}
      onClick={onClick}
    >
      {children}
    </button>
  );
}

export default function RichTextEditor({ initialContent, onChange, disabled }) {
  const [linkError, setLinkError] = useState('');
  const editor = useEditor({
    extensions,
    content: initialContent || '<p></p>',
    editable: !disabled,
    immediatelyRender: false,
    shouldRerenderOnTransaction: true,
    editorProps: {
      attributes: {
        id: 'note-content',
        'aria-label': 'Note content',
        'aria-labelledby': 'note-content-label',
        'aria-multiline': 'true',
        class: 'rich-text-content',
      },
    },
    onUpdate: ({ editor: currentEditor }) => onChange(currentEditor.getHTML()),
  });

  useEffect(() => {
    editor?.setEditable(!disabled);
  }, [disabled, editor]);

  function applyLink() {
    if (!editor) return;
    const currentHref = editor.getAttributes('link').href || '';
    const value = window.prompt('Enter a secure link (https://, http://, or mailto:)', currentHref);
    if (value === null) return;

    if (!value.trim()) {
      editor.chain().focus().unsetLink().run();
      setLinkError('');
      return;
    }

    const href = normalizeLinkUrl(value);
    if (!href) {
      setLinkError('Enter a valid http, https, or mailto link.');
      return;
    }

    editor.chain().focus().setLink({ href }).run();
    setLinkError('');
  }

  const unavailable = !editor || disabled;

  return (
    <div className="rich-text-editor">
      <div className="rich-text-toolbar" role="toolbar" aria-label="Text formatting">
        <ToolbarButton label="Bold" active={editor?.isActive('bold')} disabled={unavailable} onClick={() => editor.chain().focus().toggleBold().run()}><Bold size={15} /></ToolbarButton>
        <ToolbarButton label="Italic" active={editor?.isActive('italic')} disabled={unavailable} onClick={() => editor.chain().focus().toggleItalic().run()}><Italic size={15} /></ToolbarButton>
        <ToolbarButton label="Underline" active={editor?.isActive('underline')} disabled={unavailable} onClick={() => editor.chain().focus().toggleUnderline().run()}><UnderlineIcon size={15} /></ToolbarButton>
        <span className="rich-text-divider" aria-hidden="true" />
        <ToolbarButton label="Heading 1" active={editor?.isActive('heading', { level: 1 })} disabled={unavailable} onClick={() => editor.chain().focus().toggleHeading({ level: 1 }).run()}><Heading1 size={16} /></ToolbarButton>
        <ToolbarButton label="Heading 2" active={editor?.isActive('heading', { level: 2 })} disabled={unavailable} onClick={() => editor.chain().focus().toggleHeading({ level: 2 }).run()}><Heading2 size={16} /></ToolbarButton>
        <ToolbarButton label="Heading 3" active={editor?.isActive('heading', { level: 3 })} disabled={unavailable} onClick={() => editor.chain().focus().toggleHeading({ level: 3 }).run()}><Heading3 size={16} /></ToolbarButton>
        <span className="rich-text-divider" aria-hidden="true" />
        <ToolbarButton label="Bullet list" active={editor?.isActive('bulletList')} disabled={unavailable} onClick={() => editor.chain().focus().toggleBulletList().run()}><List size={16} /></ToolbarButton>
        <ToolbarButton label="Numbered list" active={editor?.isActive('orderedList')} disabled={unavailable} onClick={() => editor.chain().focus().toggleOrderedList().run()}><ListOrdered size={16} /></ToolbarButton>
        <ToolbarButton label="Add or edit link" active={editor?.isActive('link')} disabled={unavailable} onClick={applyLink}><Link2 size={15} /></ToolbarButton>
        <span className="rich-text-divider" aria-hidden="true" />
        <ToolbarButton label="Align left" active={editor?.isActive({ textAlign: 'left' })} disabled={unavailable} onClick={() => editor.chain().focus().setTextAlign('left').run()}><AlignLeft size={15} /></ToolbarButton>
        <ToolbarButton label="Align center" active={editor?.isActive({ textAlign: 'center' })} disabled={unavailable} onClick={() => editor.chain().focus().setTextAlign('center').run()}><AlignCenter size={15} /></ToolbarButton>
        <ToolbarButton label="Align right" active={editor?.isActive({ textAlign: 'right' })} disabled={unavailable} onClick={() => editor.chain().focus().setTextAlign('right').run()}><AlignRight size={15} /></ToolbarButton>
        <ToolbarButton label="Justify text" active={editor?.isActive({ textAlign: 'justify' })} disabled={unavailable} onClick={() => editor.chain().focus().setTextAlign('justify').run()}><AlignJustify size={15} /></ToolbarButton>
      </div>
      <EditorContent editor={editor} />
      {linkError && <p className="rich-text-error" role="alert">{linkError}</p>}
    </div>
  );
}
