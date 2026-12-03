import { useRef, useState } from 'react';
import { Image as ImageIcon, BarChart2, Send, X, RotateCcw } from 'lucide-react';
import { validateImageFile } from '../lib/imageUtils';

export default function Composer({
  onSendText,
  onSendImage,
  onOpenPollModal,
  disabled,
}) {
  const [draft, setDraft] = useState('');
  const [textMutationId, setTextMutationId] = useState(() => crypto.randomUUID());
  const [selectedFile, setSelectedFile] = useState(null);
  const [previewUrl, setPreviewUrl] = useState('');
  const [caption, setCaption] = useState('');
  const [imageMutationId, setImageMutationId] = useState(() => crypto.randomUUID());
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');
  const fileInputRef = useRef(null);

  function clearImageSelection() {
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setSelectedFile(null);
    setPreviewUrl('');
    setCaption('');
    setImageMutationId(crypto.randomUUID());
    if (fileInputRef.current) fileInputRef.current.value = '';
  }

  function handleFileChange(e) {
    setError('');
    const file = e.target.files?.[0];
    if (!file) return;
    const check = validateImageFile(file);
    if (!check.valid) {
      setError(check.error);
      if (fileInputRef.current) fileInputRef.current.value = '';
      return;
    }
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setSelectedFile(file);
    setPreviewUrl(URL.createObjectURL(file));
    setImageMutationId(crypto.randomUUID());
  }

  async function handleSubmitText(e) {
    e?.preventDefault();
    if (sending || disabled) return;
    const trimmed = draft.trim();
    if (!trimmed) {
      setError('Cannot send a blank message.');
      return;
    }
    setError('');
    setSending(true);
    try {
      await onSendText(trimmed, textMutationId);
      setDraft('');
      setTextMutationId(crypto.randomUUID());
    } catch (err) {
      setError(err?.message || 'Failed to send message. You can retry.');
    } finally {
      setSending(false);
    }
  }

  async function handleSendImage() {
    if (!selectedFile || sending || disabled) return;
    setError('');
    setSending(true);
    try {
      await onSendImage(selectedFile, caption, imageMutationId);
      clearImageSelection();
    } catch (err) {
      setError(err?.message || 'Image upload failed. You can retry.');
    } finally {
      setSending(false);
    }
  }

  return (
    <div className="composer-wrap">
      {error && (
        <div className="composer-error" role="alert" data-testid="composer-error">
          <span>{error}</span>
          {selectedFile ? (
            <button type="button" className="btn" onClick={handleSendImage} disabled={sending}>
              <RotateCcw size={13} /> Retry
            </button>
          ) : draft.trim() ? (
            <button type="button" className="btn" onClick={handleSubmitText} disabled={sending}>
              <RotateCcw size={13} /> Retry
            </button>
          ) : null}
        </div>
      )}

      {selectedFile && (
        <div className="image-preview-box" data-testid="image-preview-box">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <strong style={{ fontSize: '0.84rem' }}>Image Preview</strong>
            <button
              type="button"
              className="btn btn-icon"
              onClick={clearImageSelection}
              aria-label="Cancel image"
              data-testid="cancel-image-btn"
            >
              <X size={15} />
            </button>
          </div>
          <img src={previewUrl} alt="Upload preview" />
          <div style={{ display: 'flex', gap: '8px' }}>
            <input
              type="text"
              placeholder="Add an optional caption…"
              value={caption}
              maxLength={500}
              onChange={(e) => setCaption(e.target.value)}
              data-testid="image-caption-input"
              style={{ flex: 1, padding: '8px 10px', borderRadius: '8px', border: '1px solid var(--border)' }}
            />
            <button
              type="button"
              className="btn btn-primary"
              onClick={handleSendImage}
              disabled={sending}
              data-testid="send-image-btn"
            >
              <Send size={15} />
              {sending ? 'Uploading…' : 'Send'}
            </button>
          </div>
        </div>
      )}

      <form className="composer-form" onSubmit={handleSubmitText}>
        <input
          ref={fileInputRef}
          type="file"
          accept="image/jpeg,image/png,image/webp"
          onChange={handleFileChange}
          style={{ display: 'none' }}
          data-testid="image-file-input"
        />
        <button
          type="button"
          className="btn btn-icon"
          onClick={() => fileInputRef.current?.click()}
          disabled={sending || disabled}
          title="Share an image"
          aria-label="Image"
          data-testid="open-image-btn"
        >
          <ImageIcon size={18} />
        </button>

        <button
          type="button"
          className="btn btn-icon"
          onClick={onOpenPollModal}
          disabled={sending || disabled}
          title="Create a poll"
          aria-label="Poll"
          data-testid="open-poll-btn"
        >
          <BarChart2 size={18} />
        </button>

        <textarea
          rows={1}
          className="composer-input"
          placeholder="Message anonymously…"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey) {
              e.preventDefault();
              handleSubmitText();
            }
          }}
          disabled={sending || disabled}
          data-testid="message-input"
        />

        <button
          type="submit"
          className="btn btn-primary"
          disabled={sending || disabled}
          data-testid="send-message-btn"
        >
          <Send size={15} />
          Send
        </button>
      </form>
    </div>
  );
}
