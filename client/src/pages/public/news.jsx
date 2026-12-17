import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { newsApi } from '../../api/news.api';
import Spinner from '../../components/common/Spinner';
import Modal from '../../components/common/Modal';

function formatShortDate(value) {
  if (!value) return '';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short' });
}

export default function News() {
  const [selectedArticle, setSelectedArticle] = useState(null);

  const { data, isLoading } = useQuery({
    queryKey: ['news-public'],
    queryFn: () => newsApi.list({ limit: 24 }),
    staleTime: 30_000,
  });

  const articles = data?.articles || [];

  return (
    <>
      <div className="hero small">
        <img
          src="/img/heroes/news-hero.jpg"
          alt=""
          style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover' }}
        />
        <div
          className="wrapper opacity-mask d-flex align-items-center justify-content-center"
          data-opacity-mask="rgba(0, 0, 0, 0.55)"
        >
          <div className="container">
            <small className="slide-animated one">LuxuryStay Hospitality</small>
            <h3 className="slide-animated two">News &amp; Events</h3>
          </div>
        </div>
      </div>

      <div className="container margin_120_95">
        {isLoading ? (
          <Spinner label="Loading news & events…" />
        ) : articles.length === 0 ? (
          <div style={{ textAlign: 'center', padding: '40px 16px', color: '#8a8f99' }}>
            <p style={{ fontSize: 16, margin: 0 }}>No news articles yet.</p>
          </div>
        ) : (
          <div className="row justify-content-center home">
            {articles.map((post) => (
              <div className="item col-xl-4 col-lg-6" key={post._id}>
                <div
                  className="box_contents"
                  style={{ cursor: 'pointer' }}
                  onClick={() => setSelectedArticle(post)}
                >
                  <figure>
                    <img
                      src={post.image?.url || '/img/blog-1.jpg'}
                      alt={post.title}
                      className="img-fluid"
                      style={{ width: '100%', height: 240, objectFit: 'cover' }}
                    />
                    <em>{formatShortDate(post.date || post.createdAt)}</em>
                  </figure>
                  <div className="wrapper">
                    <small>
                      {post.category}
                      <span />
                    </small>
                    <h2>{post.title}</h2>
                    <p style={{ fontSize: 13, color: '#8a8f99' }}>{post.excerpt}</p>
                    <em>Read more</em>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      <Modal
        open={Boolean(selectedArticle)}
        title={selectedArticle?.title || ''}
        onClose={() => setSelectedArticle(null)}
        size="lg"
      >
        {selectedArticle ? (
          <div>
            {selectedArticle.image?.url ? (
              <img
                src={selectedArticle.image.url}
                alt={selectedArticle.title}
                style={{ width: '100%', maxHeight: 340, objectFit: 'cover', borderRadius: 8, marginBottom: 16 }}
              />
            ) : null}
            <div style={{ display: 'flex', gap: 12, alignItems: 'center', marginBottom: 12, fontSize: 13, color: '#8a8f99' }}>
              <span style={{ textTransform: 'uppercase', letterSpacing: 1, color: '#978667', fontWeight: 600 }}>
                {selectedArticle.category}
              </span>
              <span>·</span>
              <span>{new Date(selectedArticle.date || selectedArticle.createdAt).toLocaleDateString()}</span>
            </div>
            <p style={{ fontSize: 15, color: '#333', lineHeight: 1.7, whiteSpace: 'pre-line', margin: 0 }}>
              {selectedArticle.content}
            </p>
          </div>
        ) : null}
      </Modal>
    </>
  );
}
