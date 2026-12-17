import { useEffect, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import { invoiceApi } from '../../api/invoice.api';
import { useAuth } from '../../hooks/useAuth';
import { useSocket } from '../../hooks/useSocket';
import { INVOICE_STATUSES } from '../../utils/constants';
import { formatDate, formatMoney, fullName } from '../../utils/format';
import Badge from '../../components/common/Badge';
import KpiCard from '../../components/common/KpiCard';
import Spinner from '../../components/common/Spinner';
import EmptyState from '../../components/common/EmptyState';
import Pagination from '../../components/common/Pagination';
import Modal from '../../components/common/Modal';

export default function Billing() {
  const { isAdmin } = useAuth();
  const { subscribe } = useSocket();
  const queryClient = useQueryClient();
  const [status, setStatus] = useState('');
  const [page, setPage] = useState(1);
  const [payTarget, setPayTarget] = useState(null);

  useEffect(() => {
    const off = subscribe('dashboard:update', () => {
      queryClient.invalidateQueries({ queryKey: ['invoices'] });
      queryClient.invalidateQueries({ queryKey: ['invoice-stats'] });
    });
    return off;
  }, [subscribe, queryClient]);

  const { data: stats } = useQuery({
    queryKey: ['invoice-stats'],
    queryFn: () => invoiceApi.stats(),
    enabled: isAdmin,
    staleTime: 30_000,
  });

  const { data, isLoading } = useQuery({
    queryKey: ['invoices', { status, page }],
    queryFn: () => invoiceApi.list({ status: status || undefined, page, limit: 20 }),
    staleTime: 15_000,
  });
  const invoices = data?.invoices || [];

  const invalidate = () => {
    queryClient.invalidateQueries({ queryKey: ['invoices'] });
    queryClient.invalidateQueries({ queryKey: ['invoice-stats'] });
  };

  return (
    <>
      <div className="ls-page-head">
        <div>
          <h1>Billing &amp; Invoices</h1>
          <p>Invoices, payments and outstanding balances.</p>
        </div>
      </div>

      {isAdmin && stats ? (
        <div className="ls-kpi-grid" style={{ marginBottom: 22 }}>
          <KpiCard label="Revenue MTD" value={formatMoney(stats.totalRevenueMTD)} icon="bi-cash-stack" />
          <KpiCard label="Outstanding" value={formatMoney(stats.outstanding)} icon="bi-clock-history" />
          <KpiCard label="Collected Today" value={formatMoney(stats.collectedToday)} icon="bi-wallet2" />
          <KpiCard label="Avg Daily Rate" value={formatMoney(stats.avgDailyRate)} icon="bi-graph-up" />
        </div>
      ) : null}

      <div className="ls-card">
        <select className="ls-input" style={{ width: 200, marginBottom: 16 }} value={status} onChange={(e) => { setStatus(e.target.value); setPage(1); }} aria-label="Filter by invoice status">
          <option value="">All statuses</option>
          {INVOICE_STATUSES.map((s) => (
            <option key={s} value={s}>{s}</option>
          ))}
        </select>

        {isLoading ? (
          <Spinner label="Loading invoices…" />
        ) : invoices.length === 0 ? (
          <EmptyState icon="bi-receipt" title="No invoices found" />
        ) : (
          <>
            <div style={{ overflowX: 'auto' }}>
              <table className="ls-table">
                <thead>
                  <tr>
                    <th>Invoice</th>
                    <th>Guest</th>
                    <th>Issued</th>
                    <th>Total</th>
                    <th>Paid</th>
                    <th>Status</th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {invoices.map((invoice) => {
                    const balance = Math.max(0, (invoice.total || 0) - (invoice.amountPaid || 0));
                    return (
                      <tr key={invoice._id}>
                        <td><strong>{invoice.invoiceNumber || 'Draft'}</strong></td>
                        <td>{fullName(invoice.guest)}</td>
                        <td>{formatDate(invoice.issuedAt)}</td>
                        <td>{formatMoney(invoice.total)}</td>
                        <td>{formatMoney(invoice.amountPaid)}</td>
                        <td><Badge status={invoice.status} /></td>
                        <td>
                          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                            {!['paid', 'cancelled'].includes(invoice.status) ? (
                              <button type="button" className="ls-btn gold sm" onClick={() => setPayTarget(invoice)}>
                                Pay
                              </button>
                            ) : null}
                            <button
                              type="button"
                              className="ls-btn outline sm"
                              onClick={async () => {
                                try {
                                  const res = await invoiceApi.downloadPdf(invoice._id);
                                  const url = window.URL.createObjectURL(new Blob([res.data], { type: 'application/pdf' }));
                                  const link = document.createElement('a');
                                  link.href = url;
                                  link.download = `invoice-${invoice.invoiceNumber || invoice._id}.pdf`;
                                  document.body.appendChild(link);
                                  link.click();
                                  link.remove();
                                  window.URL.revokeObjectURL(url);
                                } catch {
                                  // interceptor
                                }
                              }}
                            >
                              PDF
                            </button>
                            <button
                              type="button"
                              className="ls-btn ghost sm"
                              onClick={async () => {
                                try {
                                  await invoiceApi.emailInvoice(invoice._id);
                                  toast.success('Invoice emailed to guest');
                                } catch {
                                  // interceptor
                                }
                              }}
                            >
                              Email
                            </button>
                            {balance > 0 ? <span style={{ fontSize: 12, color: '#8a8f99' }}>Bal {formatMoney(balance)}</span> : null}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <Pagination pagination={data?.pagination} onPageChange={setPage} />
          </>
        )}
      </div>

      <RecordPaymentModal invoice={payTarget} onClose={() => setPayTarget(null)} onDone={invalidate} />
    </>
  );
}

function RecordPaymentModal({ invoice, onClose, onDone }) {
  const [form, setForm] = useState({ amount: '', method: 'card', transactionId: '' });
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (invoice) {
      const balance = Math.max(0, (invoice.total || 0) - (invoice.amountPaid || 0));
      setForm({ amount: balance ? String(balance) : '', method: 'card', transactionId: '' });
    }
  }, [invoice]);

  if (!invoice) return null;
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));
  const balance = Math.max(0, (invoice.total || 0) - (invoice.amountPaid || 0));

  return (
    <Modal open={Boolean(invoice)} title={`Record payment — ${invoice.invoiceNumber || 'invoice'}`} onClose={onClose}>
      <p style={{ fontSize: 13, color: '#8a8f99' }}>
        Outstanding balance: <strong style={{ color: '#333' }}>{formatMoney(balance)}</strong>
      </p>
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          setSaving(true);
          try {
            await invoiceApi.recordPayment(invoice._id, {
              amount: Number(form.amount),
              method: form.method,
              transactionId: form.transactionId || undefined,
            });
            toast.success('Payment recorded');
            onDone();
            onClose();
          } catch {
            // interceptor
          } finally {
            setSaving(false);
          }
        }}
      >
        <div className="form-group">
          <label htmlFor="amount">Amount (USD)</label>
          <input id="amount" type="number" min="0.01" step="0.01" max={balance || undefined} className="form-control" value={form.amount} onChange={set('amount')} required />
        </div>
        <div className="form-group">
          <label htmlFor="method">Method</label>
          <select id="method" className="form-control" value={form.method} onChange={set('method')}>
            <option value="card">Card</option>
            <option value="cash">Cash</option>
            <option value="bank_transfer">Bank transfer</option>
            <option value="other">Other</option>
          </select>
        </div>
        <div className="form-group">
          <label htmlFor="transactionId">Transaction ID (optional)</label>
          <input id="transactionId" className="form-control" value={form.transactionId} onChange={set('transactionId')} />
        </div>
        <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end' }}>
          <button type="button" className="ls-btn outline" onClick={onClose}>Cancel</button>
          <button type="submit" className="ls-btn gold" disabled={saving}>{saving ? 'Saving…' : 'Record payment'}</button>
        </div>
      </form>
    </Modal>
  );
}
