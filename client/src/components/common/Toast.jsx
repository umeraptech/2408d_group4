import { Toaster } from 'react-hot-toast';

export default function Toast() {
  return (
    <div role="status" aria-live="polite" aria-atomic="false">
      <Toaster
        position="top-right"
        toastOptions={{
          duration: 4000,
          style: { fontSize: 13, borderRadius: 8 },
        }}
      />
    </div>
  );
}
