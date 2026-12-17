import { useState } from 'react';
import toast from 'react-hot-toast';
import { userApi } from '../../api/user.api';
import { useAuth } from '../../hooks/useAuth';
import Modal from '../../components/common/Modal';

const TIERS = [
  {
    key: 'silver',
    name: 'Silver',
    price: 0,
    blurb: 'Free',
    benefits: ['Member rates on rooms', 'Standard booking window', 'Guest portal access'],
  },
  {
    key: 'gold',
    name: 'Gold',
    price: 199,
    blurb: '$199 / year',
    benefits: ['Priority booking', '10% off spa treatments', 'Late check-out', '2,000 bonus reward points'],
  },
  {
    key: 'platinum',
    name: 'Platinum',
    price: 499,
    blurb: '$499 / year',
    benefits: ['Everything in Gold', 'Free breakfast', 'Complimentary room upgrades', 'Butler service', '5,000 bonus reward points'],
  },
];

const RANK = { silver: 0, gold: 1, platinum: 2 };

export default function UpgradeMembership() {
  const { user, refreshUser } = useAuth();
  const currentTier = (user?.membershipTier || 'silver').toLowerCase();
  const [payTier, setPayTier] = useState(null);
  const [paying, setPaying] = useState(false);
  const [card, setCard] = useState({ number: '4242 4242 4242 4242', expiry: '12/34', cvc: '123', name: '' });

  const openPay = (tier) => {
    setCard({ number: '4242 4242 4242 4242', expiry: '12/34', cvc: '123', name: user ? `${user.firstName || ''} ${user.lastName || ''}`.trim() : '' });
    setPayTier(tier);
  };

  const handlePay = async (e) => {
    e.preventDefault();
    if (!payTier) return;
    setPaying(true);
    try {
      const result = await userApi.upgradeMembership({
        targetTier: payTier.key,
        paymentMethod: 'card',
        transactionId: `fake_txn_${Date.now()}`,
      });
      toast.success(`Upgraded to ${payTier.name}! Confirmation email sent.`);
      await refreshUser();
      setPayTier(null);
      void result;
    } catch {
      // interceptor toast
    } finally {
      setPaying(false);
    }
  };

  const set = (k) => (e) => setCard((c) => ({ ...c, [k]: e.target.value }));

  return (
    <>
      <div className="ls-page-head">
        <div>
          <h1>Membership</h1>
          <p>
            You are a{' '}
            <span className="ls-badge gold" style={{ textTransform: 'capitalize' }}>{currentTier} Member</span>{' '}
            with {user?.rewardPoints || 0} reward points.
          </p>
        </div>
      </div>

      {currentTier === 'platinum' ? (
        <div className="ls-card" style={{ marginBottom: 20, borderLeft: '4px solid var(--ls-gold)', background: '#faf8f5' }}>
          <strong><i className="bi bi-award-fill" style={{ color: 'var(--ls-gold)', marginRight: 8 }} />You are already at the highest tier (Platinum).</strong>
        </div>
      ) : null}

      <div className="row g-4">
        {TIERS.map((tier) => {
          const isCurrent = tier.key === currentTier;
          const isDowngrade = RANK[tier.key] < RANK[currentTier];
          return (
            <div className="col-lg-4" key={tier.key}>
              <div className="ls-card" style={{ height: '100%', border: isCurrent ? '2px solid var(--ls-gold)' : undefined }}>
                <div style={{ textAlign: 'center', marginBottom: 12 }}>
                  <h3 style={{ textTransform: 'capitalize' }}>{tier.name}</h3>
                  <div style={{ fontSize: 22, fontWeight: 700, color: 'var(--ls-gold)' }}>{tier.blurb}</div>
                  {isCurrent ? (
                    <div style={{ fontSize: 12, color: '#8a8f99', marginTop: 4 }}>Your current tier</div>
                  ) : null}
                </div>
                <ul style={{ listStyle: 'none', padding: 0, fontSize: 14 }}>
                  {tier.benefits.map((b) => (
                    <li key={b} style={{ padding: '6px 0' }}>
                      <i className="bi bi-check2" style={{ color: 'var(--ls-gold)' }} /> {b}
                    </li>
                  ))}
                </ul>
                {currentTier !== 'platinum' ? (
                  <button
                    type="button"
                    className="ls-btn gold w-100"
                    disabled={isCurrent || isDowngrade}
                    onClick={() => openPay(tier)}
                  >
                    {isCurrent ? 'Current Tier' : isDowngrade ? 'Lower Tier' : `Upgrade to ${tier.name}`}
                  </button>
                ) : null}
              </div>
            </div>
          );
        })}
      </div>

      <Modal open={Boolean(payTier)} title={payTier ? `Upgrade to ${payTier.name}` : ''} onClose={() => setPayTier(null)}>
        {payTier ? (
          <form onSubmit={handlePay}>
            <p style={{ fontSize: 13, color: '#8a8f99' }}>
              Demo checkout — no real charge will be made. Amount: <strong>${payTier.price}.00 USD</strong>
            </p>
            <div className="form-group">
              <label htmlFor="cardNumber">Card number</label>
              <input id="cardNumber" className="form-control" value={card.number} onChange={set('number')} required inputMode="numeric" />
            </div>
            <div className="row g-3">
              <div className="col-6 form-group">
                <label htmlFor="cardExpiry">Expiry</label>
                <input id="cardExpiry" className="form-control" value={card.expiry} onChange={set('expiry')} required />
              </div>
              <div className="col-6 form-group">
                <label htmlFor="cardCvc">CVC</label>
                <input id="cardCvc" className="form-control" value={card.cvc} onChange={set('cvc')} required inputMode="numeric" />
              </div>
            </div>
            <div className="form-group">
              <label htmlFor="cardName">Name on card</label>
              <input id="cardName" className="form-control" value={card.name} onChange={set('name')} required />
            </div>
            <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end' }}>
              <button type="button" className="ls-btn outline" onClick={() => setPayTier(null)}>Cancel</button>
              <button type="submit" className="ls-btn gold" disabled={paying}>
                {paying ? 'Processing…' : `Pay $${payTier.price}`}
              </button>
            </div>
          </form>
        ) : null}
      </Modal>
    </>
  );
}
