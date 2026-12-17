import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import Badge, { badgeVariant } from '../components/common/Badge';
import KpiCard from '../components/common/KpiCard';
import Pagination from '../components/common/Pagination';
import Modal from '../components/common/Modal';

describe('Badge', () => {
  it('maps known statuses to variants', () => {
    expect(badgeVariant('confirmed')).toBe('success');
    expect(badgeVariant('occupied')).toBe('info');
    expect(badgeVariant('CLEANING')).toBe('warning');
    expect(badgeVariant('unknown-status')).toBe('muted');
    expect(badgeVariant(null)).toBe('muted');
  });

  it('renders a humanised label from the status', () => {
    render(<Badge status="checked_in" />);
    expect(screen.getByText('checked in')).toBeInTheDocument();
  });

  it('prefers an explicit label', () => {
    render(<Badge status="paid" label="Settled" />);
    expect(screen.getByText('Settled')).toBeInTheDocument();
  });
});

describe('KpiCard', () => {
  it('renders label, value and meta', () => {
    render(<KpiCard label="Occupancy" value="82%" meta="+4 today" />);
    expect(screen.getByText('Occupancy')).toBeInTheDocument();
    expect(screen.getByText('82%')).toBeInTheDocument();
    expect(screen.getByText('+4 today')).toBeInTheDocument();
  });

  it('omits meta when not provided', () => {
    render(<KpiCard label="Revenue" value="$420.00" />);
    expect(screen.queryByText('+4 today')).not.toBeInTheDocument();
  });
});

describe('Pagination', () => {
  it('renders nothing for a single page', () => {
    const { container } = render(<Pagination pagination={{ page: 1, pages: 1 }} onPageChange={vi.fn()} />);
    expect(container).toBeEmptyDOMElement();
  });

  it('calls onPageChange for prev/next and disables ends', () => {
    const onPageChange = vi.fn();
    render(<Pagination pagination={{ page: 2, pages: 3 }} onPageChange={onPageChange} />);
    expect(screen.getByText('Page 2 of 3')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /previous page/i }));
    expect(onPageChange).toHaveBeenCalledWith(1);
    fireEvent.click(screen.getByRole('button', { name: /next page/i }));
    expect(onPageChange).toHaveBeenCalledWith(3);
  });

  it('disables prev on the first page and next on the last', () => {
    const { rerender } = render(<Pagination pagination={{ page: 1, pages: 3 }} onPageChange={vi.fn()} />);
    expect(screen.getByRole('button', { name: /previous page/i })).toBeDisabled();
    expect(screen.getByRole('button', { name: /next page/i })).not.toBeDisabled();
    rerender(<Pagination pagination={{ page: 3, pages: 3 }} onPageChange={vi.fn()} />);
    expect(screen.getByRole('button', { name: /next page/i })).toBeDisabled();
  });
});

describe('Modal', () => {
  it('renders nothing when closed', () => {
    render(<Modal open={false} title="Hi" onClose={vi.fn()}>Body</Modal>);
    expect(screen.queryByText('Body')).not.toBeInTheDocument();
  });

  it('exposes dialog semantics tied to its title', () => {
    render(<Modal open title="Confirm" onClose={vi.fn()}>Body</Modal>);
    const dialog = screen.getByRole('dialog');
    expect(dialog).toHaveAttribute('aria-modal', 'true');
    expect(dialog).toHaveAttribute('aria-labelledby');
    expect(screen.getByRole('heading', { name: 'Confirm' })).toBeInTheDocument();
  });

  it('closes on Escape and on the close button', () => {
    const onClose = vi.fn();
    render(<Modal open title="Confirm" onClose={onClose}>Body</Modal>);
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(onClose).toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: /close dialog/i }));
    expect(onClose).toHaveBeenCalledTimes(2);
  });
});
