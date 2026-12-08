import assert from 'node:assert/strict';
import test from 'node:test';
import { normalizeLinkUrl, plainTextToHtml, richTextToPlainText } from '../src/noteContent.js';

test('legacy plain text is escaped before it enters the rich-text editor', () => {
  assert.equal(
    plainTextToHtml('<strong>text</strong>\nsecond & line'),
    '<p>&lt;strong&gt;text&lt;/strong&gt;</p><p>second &amp; line</p>',
  );
});

test('rich-text previews become searchable plain text', () => {
  assert.equal(
    richTextToPlainText('<h2>Heading</h2><p><strong>Bold</strong> &amp; clear</p><ul><li><p>Item</p></li></ul>'),
    'Heading Bold & clear Item',
  );
});

test('editor links allow only web and mailto protocols', () => {
  assert.equal(normalizeLinkUrl('example.com'), 'https://example.com/');
  assert.equal(normalizeLinkUrl('mailto:person@example.com'), 'mailto:person@example.com');
  assert.equal(normalizeLinkUrl('javascript:alert(1)'), null);
});
