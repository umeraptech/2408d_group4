import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import { newsApi } from '../../api/news.api';
import { useAuth } from '../../hooks/useAuth';
import { formatDate, toInputDate } from '../../utils/format';
import Badge from '../../components/common/Badge';
import Spinner from '../../components/common/Spinner';
import EmptyState from '../../components/common/EmptyState';
import Pagination from '../../components/common/Pagination';
import Modal from '../../components/common/Modal';
import ConfirmDialog from '../../components/common/ConfirmDialog';

const CATEGORIES = ['Travel', 'Event', 'Spa', 'Restaurant', 'News'];

const EMPTY_FORM = {
  title: '',
  category: 'News',
  excerpt: '',
  content: '',
  date: '',
  isPublished: true,
};

export default function News() {
  const { isAdmin } = useAuth();
  const queryClient = useQueryClient();
  const [page, setPage] = useState(1);
  const [categoryFilter, setCategoryFilter] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [editingArticle, setEditingArticle] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null);

  const { data, isLoading } = useQuery({
    queryKey: ['news-admin', { page, categoryFilter }],
    queryFn: () => newsApi.listAdmin({ page, limit: 20, category: categoryFilter || undefined }),
    staleTime: 15_000,
  });

  const articles = data?.articles || [];

  const invalidate = () => {
    queryClient.invalidateQueries({ queryKey: ['news-admin'] });
    queryClient.invalidateQueries({ queryKey: ['news-public'] });
  };

  const deleteMutation = useMutation({
    mutationFn: (id) => newsApi.remove(id),
    onSuccess: () => {
      toast.success('Article deleted');
      setDeleteTarget(null);
      invalidate();
    },
  });

  const openCreate = () => {
    setEditingArticle(null);
    setModalOpen(true);
  };

  const openEdit = (article) => {
    setEditingArticle(article);
    setModalOpen(true);
  };

  return (
    <>
      <div className="ls-page-head">
        <div>
          <h1>News &amp; Events</h1>
          <p>Create and manage published stories, events, and announcements.</p>
        </div>
        <div className="actions">
          <button type="button" className="ls-btn gold" onClick={openCreate}>
            <i className="bi bi-plus-lg" /> Add Article
          </button>
        </div>
      </div>

      <div className="ls-card">
        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', marginBottom: 16 }}>
          <select
            className="ls-input"
            style={{ width: 200 }}
            value={categoryFilter}
            onChange={(e) => {
              setCategoryFilter(e.target.value);
              setPage(1);
            }}
            aria-label="Filter by category"
          >
            <option value="">All categories</option>
            {CATEGORIES.map((c) => (
              <option key={c} value={c}>{c}</option>
            ))}
          </select>
        </div>

        {isLoading ? (
          <Spinner label="Loading articles…" />
        ) : articles.length === 0 ? (
          <EmptyState icon="bi-newspaper" title="No news articles yet" text="Click Add Article to publish your first update." />
        ) : (
          <>
            <div style={{ overflowX: 'auto' }}>
              <table className="ls-table">
                <thead>
                  <tr>
                    <th>Image</th>
                    <th>Title</th>
                    <th>Category</th>
                    <th>Date</th>
                    <th>Status</th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {articles.map((article) => (
                    <tr key={article._id}>
                      <td>
                        {article.image?.url ? (
                          <img
                            src={article.image.url}
                            alt={article.title}
                            style={{ width: 60, height: 42, objectFit: 'cover', borderRadius: 6 }}
                          />
                        ) : (
                          <span style={{ color: '#8a8f99' }}>—</span>
                        )}
                      </td>
                      <td>
                        <strong>{article.title}</strong>
                        <div style={{ fontSize: 12, color: '#8a8f99', maxWidth: 320, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                          {article.excerpt}
                        </div>
                      </td>
                      <td>
                        <Badge status="info" label={article.category} />
                      </td>
                      <td>{formatDate(article.date || article.createdAt)}</td>
                      <td>
                        <Badge
                          status={article.isPublished ? 'confirmed' : 'pending'}
                          label={article.isPublished ? 'Published' : 'Draft'}
                        />
                      </td>
                      <td>
                        <div style={{ display: 'flex', gap: 8 }}>
                          <button type="button" className="ls-btn outline sm" onClick={() => openEdit(article)}>
                            <i className="bi bi-pencil" /> Edit
                          </button>
                          {isAdmin ? (
                            <button
                              type="button"
                              className="ls-btn danger sm"
                              onClick={() => setDeleteTarget(article)}
                            >
                              <i className="bi bi-trash" /> Delete
                            </button>
                          ) : null}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <Pagination pagination={data?.pagination} onPageChange={setPage} />
          </>
        )}
      </div>

      <ArticleFormModal
        open={modalOpen}
        article={editingArticle}
        onClose={() => setModalOpen(false)}
        onDone={invalidate}
      />

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete article?"
        message={`Remove "${deleteTarget?.title || ''}"? This will hide it from the public news page.`}
        confirmLabel="Delete"
        danger
        busy={deleteMutation.isPending}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={() => deleteTarget && deleteMutation.mutate(deleteTarget._id)}
      />
    </>
  );
}

function ArticleFormModal({ open, article, onClose, onDone }) {
  const [form, setForm] = useState(EMPTY_FORM);
  const [imageFile, setImageFile] = useState(null);
  const [imagePreview, setImagePreview] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    if (article) {
      setForm({
        title: article.title || '',
        category: article.category || 'News',
        excerpt: article.excerpt || '',
        content: article.content || '',
        date: toInputDate(article.date || article.createdAt),
        isPublished: Boolean(article.isPublished),
      });
    } else {
      setForm({
        ...EMPTY_FORM,
        date: toInputDate(new Date()),
      });
    }
    setImageFile(null);
    setImagePreview('');
  }, [open, article]);

  useEffect(() => () => { if (imagePreview) URL.revokeObjectURL(imagePreview); }, [imagePreview]);

  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));

  const handleImageChange = (e) => {
    const file = e.target.files?.[0] || null;
    if (imagePreview) URL.revokeObjectURL(imagePreview);
    setImageFile(file);
    setImagePreview(file ? URL.createObjectURL(file) : '');
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      const formData = new FormData();
      formData.append('title', form.title);
      formData.append('category', form.category);
      formData.append('excerpt', form.excerpt);
      formData.append('content', form.content);
      if (form.date) formData.append('date', form.date);
      formData.append('isPublished', String(form.isPublished));
      if (imageFile) formData.append('image', imageFile);

      if (article) {
        await newsApi.update(article._id, formData);
        toast.success('Article updated');
      } else {
        await newsApi.create(formData);
        toast.success('Article created');
      }
      onDone();
      onClose();
    } catch {
      // interceptor
    } finally {
      setSaving(false);
    }
  };

  const previewUrl = imagePreview || article?.image?.url || '';

  return (
    <Modal open={open} title={article ? 'Edit Article' : 'Add Article'} onClose={onClose} size="lg">
      <form onSubmit={handleSubmit}>
        <div className="form-group">
          <label htmlFor="newsImage">Cover Image (optional)</label>
          <input
            id="newsImage"
            type="file"
            accept="image/jpeg,image/png,image/webp,image/gif,image/avif"
            className="form-control"
            onChange={handleImageChange}
          />
          {previewUrl ? (
            <img
              src={previewUrl}
              alt="Preview"
              style={{ marginTop: 10, maxHeight: 160, borderRadius: 8, objectFit: 'cover' }}
            />
          ) : null}
        </div>

        <div className="row g-3">
          <div className="col-md-8 form-group">
            <label htmlFor="newsTitle">Title</label>
            <input
              id="newsTitle"
              className="form-control"
              value={form.title}
              onChange={set('title')}
              required
              maxLength={200}
            />
          </div>
          <div className="col-md-4 form-group">
            <label htmlFor="newsCategory">Category</label>
            <select id="newsCategory" className="form-control" value={form.category} onChange={set('category')}>
              {CATEGORIES.map((c) => (
                <option key={c} value={c}>{c}</option>
              ))}
            </select>
          </div>
        </div>

        <div className="row g-3">
          <div className="col-md-6 form-group">
            <label htmlFor="newsDate">Date</label>
            <input id="newsDate" type="date" className="form-control" value={form.date} onChange={set('date')} />
          </div>
          <div className="col-md-6 form-group d-flex align-items-end">
            <label style={{ display: 'flex', alignItems: 'center', gap: 8, cursor: 'pointer', marginBottom: 8 }}>
              <input
                type="checkbox"
                checked={form.isPublished}
                onChange={(e) => setForm((f) => ({ ...f, isPublished: e.target.checked }))}
              />
              <span>Publish immediately</span>
            </label>
          </div>
        </div>

        <div className="form-group">
          <label htmlFor="newsExcerpt">Excerpt</label>
          <input
            id="newsExcerpt"
            className="form-control"
            value={form.excerpt}
            onChange={set('excerpt')}
            required
            maxLength={500}
            placeholder="Short summary shown on the News & Events card"
          />
        </div>

        <div className="form-group">
          <label htmlFor="newsContent">Content</label>
          <textarea
            id="newsContent"
            className="form-control"
            rows={5}
            value={form.content}
            onChange={set('content')}
            required
            placeholder="Full article body…"
          />
        </div>

        <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end', marginTop: 12 }}>
          <button type="button" className="ls-btn outline" onClick={onClose}>Cancel</button>
          <button type="submit" className="ls-btn gold" disabled={saving}>
            {saving ? 'Saving…' : article ? 'Update Article' : 'Create Article'}
          </button>
        </div>
      </form>
    </Modal>
  );
}
