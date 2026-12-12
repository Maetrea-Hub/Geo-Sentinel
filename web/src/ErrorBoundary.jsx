import { Component } from 'react';
import { CircleAlert, RotateCw } from 'lucide-react';

/** Galat tampilan di satu halaman tidak boleh mengosongkan seluruh aplikasi: navigasi dan halaman lain tetap bisa dibuka. */
export default class ErrorBoundary extends Component {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <div className="page">
        <div className="error">
          <CircleAlert size={16} />
          Halaman ini gagal ditampilkan. Untuk informasi resmi, buka magma.esdm.go.id.
          <button className="link" onClick={() => window.location.reload()}>
            <RotateCw size={13} /> Muat ulang
          </button>
        </div>
      </div>
    );
  }
}
