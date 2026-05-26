import React, { useEffect, useState, useCallback } from 'react';
import { io } from 'socket.io-client';
import { Howl, Howler } from 'howler';
import './App.css';

// Kết nối tới Server Node.js
const SERVER = `http://${window.location.hostname}:3001`;
const socket = io(SERVER);
const API = `${SERVER}/api`;

// Helper: chuyển đường dẫn tương đối thành URL tuyệt đối tới server
const mediaUrl = (path) => {
  if (!path) return '';
  if (path.startsWith('http://') || path.startsWith('https://')) return path;
  return SERVER + path;
};

// Cấu hình preset
const COLOR_PRESETS = [
  { value: 'pad-correct', label: 'Xanh lá', color: '#10b981' },
  { value: 'pad-wrong', label: 'Đỏ', color: '#f43f5e' },
  { value: 'pad-video', label: 'Tím', color: '#a855f7' },
  { value: 'pad-slide', label: 'Vàng', color: '#eab308' },
  { value: 'pad-clear', label: 'Đỏ đậm', color: '#ef4444' },
  { value: 'pad-image-sound', label: 'Xanh biển', color: '#06b6d4' },
];

const TYPE_OPTIONS = [
  { value: 'correct', label: 'Đúng ✅ (Chữ + Âm thanh)' },
  { value: 'wrong', label: 'Sai ❌ (Chữ + Âm thanh)' },
  { value: 'sound', label: 'Âm thanh 🔊 (Chữ + Âm thanh)' },
  { value: 'slide', label: 'Hình ảnh 📽️ (Chiếu Slide)' },
  { value: 'image-sound', label: 'Hình + Âm thanh 🖼️🎵' },
  { value: 'video', label: 'Video 🎬 (Phát Video)' },
  { value: 'clear', label: 'Xóa/Dừng ⏹️ (Tắt màn hình)' },
];

const EMOJIS = ['✅', '❌', '👏', '🏆', '📽️', '🎬', '⏱️', '⏹️', '🎵', '🎶', '🔔', '📢', '🎉', '🎊', '🏅', '⚽', '🥁', '🎤', '💡', '🔊'];

const FILE_TYPE_ICONS = { audio: '🎵', video: '🎬', image: '🖼️' };
const FILE_TYPE_LABELS = { audio: 'Âm thanh', video: 'Video', image: 'Hình ảnh' };

function formatFileSize(bytes) {
  if (bytes < 1024) return bytes + ' B';
  if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + ' KB';
  return (bytes / (1024 * 1024)).toFixed(1) + ' MB';
}

// --------------------------------------------------
// MODAL: Chọn file Media từ Server
// --------------------------------------------------
function FileBrowserModal({ onSelect, onClose, filterType }) {
  const [files, setFiles] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [activeTab, setActiveTab] = useState('all');

  useEffect(() => {
    fetch(`${API}/media-files`)
      .then(r => r.json())
      .then(data => { setFiles(data); setLoading(false); })
      .catch(() => setLoading(false));
  }, []);

  const filtered = files.filter(f => {
    if (activeTab !== 'all' && f.type !== activeTab) return false;
    if (search && !f.name.toLowerCase().includes(search.toLowerCase()) && !f.path.toLowerCase().includes(search.toLowerCase())) return false;
    return true;
  });

  // Nhóm theo thư mục
  const grouped = filtered.reduce((acc, f) => {
    const folder = f.folder || '/';
    if (!acc[folder]) acc[folder] = [];
    acc[folder].push(f);
    return acc;
  }, {});

  const tabs = ['all', 'audio', 'video', 'image'];
  const tabLabels = { all: '📁 Tất cả', audio: '🎵 Âm thanh', video: '🎬 Video', image: '🖼️ Hình ảnh' };

  return (
    <div className="modal-overlay" style={{ zIndex: 1100 }} onClick={onClose}>
      <div className="modal-content modal-browser" onClick={e => e.stopPropagation()}>
        <div className="modal-header">
          <h2>📂 Chọn file Media</h2>
          <button className="modal-close-btn" onClick={onClose}>✕</button>
        </div>

        <div className="browser-toolbar">
          <div className="browser-tabs">
            {tabs.map(t => (
              <button key={t} className={`browser-tab ${activeTab === t ? 'active' : ''}`} onClick={() => setActiveTab(t)}>
                {tabLabels[t]}
              </button>
            ))}
          </div>
          <input className="form-input browser-search" value={search} onChange={e => setSearch(e.target.value)} placeholder="🔍 Tìm kiếm file..." />
        </div>

        <div className="browser-content">
          {loading ? (
            <div className="browser-loading"><div className="spinner" /><p>Đang quét thư mục...</p></div>
          ) : filtered.length === 0 ? (
            <div className="browser-empty"><p>📭 Không tìm thấy file media nào</p><p className="text-muted">Hãy thêm file vào thư mục <code>Server/public/</code></p></div>
          ) : (
            Object.entries(grouped).map(([folder, folderFiles]) => (
              <div key={folder} className="browser-folder">
                <div className="browser-folder-name">📁 {folder === '/' ? 'public/' : folder}</div>
                <div className="browser-file-list">
                  {folderFiles.map(f => (
                    <button key={f.path} className="browser-file-item" onClick={() => { onSelect(f.path); onClose(); }}>
                      <span className="file-icon">{FILE_TYPE_ICONS[f.type] || '📄'}</span>
                      <div className="file-info">
                        <span className="file-name">{f.name}</span>
                        <span className="file-meta">{FILE_TYPE_LABELS[f.type]} • {formatFileSize(f.size)}</span>
                      </div>
                      <span className="file-select-hint">Chọn →</span>
                    </button>
                  ))}
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}

// --------------------------------------------------
// MODAL: Form Thêm / Sửa Pad
// --------------------------------------------------
function PadFormModal({ pad, onSave, onClose }) {
  const [form, setForm] = useState({
    type: 'sound', label: '', icon: '🎵', text: '',
    colorClass: 'pad-correct', media: '', audio: '', options: [],
    ...(pad || {})
  });
  const [saving, setSaving] = useState(false);
  const [browseTarget, setBrowseTarget] = useState(null); // 'media' | { type: 'option', index: number }
  const [uploading, setUploading] = useState(false);

  const set = (k, v) => setForm(p => ({ ...p, [k]: v }));

  // Upload file lên server
  const uploadFile = async (target, accept) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = accept || '';
    input.onchange = async (e) => {
      const file = e.target.files[0];
      if (!file) return;
      setUploading(true);
      try {
        const formData = new FormData();
        formData.append('file', file);
        const res = await fetch(`${API}/upload`, { method: 'POST', body: formData });
        const data = await res.json();
        if (data.success) {
          if (target === 'media') {
            set('media', data.path);
          } else if (target === 'audio') {
            set('audio', data.path);
          } else if (target.type === 'option') {
            updateOption(target.index, 'media', data.path);
          }
        } else {
          alert('Lỗi upload: ' + (data.error || 'Không rõ'));
        }
      } catch (err) {
        alert('Lỗi upload: ' + err.message);
      }
      setUploading(false);
    };
    input.click();
  };

  const addOption = () => set('options', [...(form.options || []), { label: '', media: '' }]);
  const updateOption = (i, k, v) => {
    const opts = [...form.options];
    opts[i] = { ...opts[i], [k]: v };
    set('options', opts);
  };
  const removeOption = (i) => set('options', form.options.filter((_, idx) => idx !== i));

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSaving(true);
    const data = { ...form };
    if (!data.options || data.options.length === 0) delete data.options;
    await onSave(data);
    setSaving(false);
  };

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal-content" onClick={e => e.stopPropagation()}>
        <div className="modal-header">
          <h2>{pad ? '✏️ Chỉnh sửa nút' : '➕ Thêm nút mới'}</h2>
          <button className="modal-close-btn" onClick={onClose}>✕</button>
        </div>
        <form onSubmit={handleSubmit} className="pad-form">
          {/* Row 1: Type + Icon */}
          <div className="form-row">
            <div className="form-group flex-2">
              <label className="form-label">Loại nút</label>
              <select className="form-input" value={form.type} onChange={e => set('type', e.target.value)}>
                {TYPE_OPTIONS.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
              </select>
            </div>
            <div className="form-group flex-1">
              <label className="form-label">Icon</label>
              <input className="form-input" value={form.icon} onChange={e => set('icon', e.target.value)} />
              <div className="emoji-grid">
                {EMOJIS.map(em => (
                  <button type="button" key={em} className={`emoji-btn ${form.icon === em ? 'active' : ''}`} onClick={() => set('icon', em)}>{em}</button>
                ))}
              </div>
            </div>
          </div>

          {/* Label */}
          <div className="form-group">
            <label className="form-label">Nhãn nút bấm <span className="required">*</span></label>
            <input className="form-input" value={form.label} onChange={e => set('label', e.target.value)} placeholder="VD: Vỗ tay, Đúng..." required />
          </div>

          {/* Display text */}
          <div className="form-group">
            <label className="form-label">Chữ hiển thị trên màn hình lớn</label>
            <input className="form-input" value={form.text} onChange={e => set('text', e.target.value)} placeholder="VD: CHÍNH XÁC!, VỖ TAY!..." />
          </div>

          {/* Color */}
          <div className="form-group">
            <label className="form-label">Màu sắc</label>
            <div className="color-options">
              {COLOR_PRESETS.map(c => (
                <button type="button" key={c.value}
                  className={`color-option ${form.colorClass === c.value ? 'active' : ''}`}
                  style={{ '--opt-color': c.color }}
                  onClick={() => set('colorClass', c.value)}>
                  <span className="color-dot" /><span>{c.label}</span>
                </button>
              ))}
            </div>
          </div>

          {/* Media URL */}
          {form.type !== 'clear' && (
            <div className="form-group">
              <label className="form-label">{form.type === 'image-sound' ? 'Đường dẫn Hình ảnh' : 'Đường dẫn Media'}</label>
              <div className="media-input-row">
                <input className="form-input flex-2" value={form.media} onChange={e => set('media', e.target.value)} placeholder={form.type === 'image-sound' ? '/assets/image.png' : '/assets/file.mp3 hoặc https://...'} />
                <button type="button" className="btn btn-browse" onClick={() => setBrowseTarget('media')}>📂 Có sẵn</button>
                <button type="button" className="btn btn-upload" onClick={() => uploadFile('media', form.type === 'image-sound' ? 'image/*' : 'audio/*,video/*,image/*')} disabled={uploading}>
                  {uploading ? '⏳' : '📤'} Tải lên
                </button>
              </div>
              <span className="form-hint">{form.type === 'image-sound' ? 'Hình ảnh (.png, .jpg, .gif, .svg)' : 'Âm thanh (.mp3, .ogg), Video (.mp4), Hình ảnh (.png, .jpg)'}</span>
            </div>
          )}

          {/* Audio URL for image-sound type */}
          {form.type === 'image-sound' && (
            <div className="form-group">
              <label className="form-label">Đường dẫn Âm thanh 🎵</label>
              <div className="media-input-row">
                <input className="form-input flex-2" value={form.audio || ''} onChange={e => set('audio', e.target.value)} placeholder="/assets/sound.mp3" />
                <button type="button" className="btn btn-browse" onClick={() => setBrowseTarget('audio')}>📂 Có sẵn</button>
                <button type="button" className="btn btn-upload" onClick={() => uploadFile('audio', 'audio/*')} disabled={uploading}>
                  {uploading ? '⏳' : '📤'} Tải lên
                </button>
              </div>
              <span className="form-hint">Âm thanh (.mp3, .ogg, .wav)</span>
            </div>
          )}

          {/* Sub-options for video */}
          {form.type === 'video' && (
            <div className="form-group">
              <label className="form-label">Danh sách tùy chọn (Dropdown)</label>
              <div className="options-list">
                {(form.options || []).map((opt, i) => (
                  <div key={i} className="option-row">
                    <input className="form-input" value={opt.label} onChange={e => updateOption(i, 'label', e.target.value)} placeholder="Nhãn..." />
                    <input className="form-input flex-2" value={opt.media} onChange={e => updateOption(i, 'media', e.target.value)} placeholder="URL media..." />
                    <button type="button" className="btn-icon-sm btn-browse-sm" onClick={() => setBrowseTarget({ type: 'option', index: i })}>📂</button>
                    <button type="button" className="btn-icon-sm btn-upload-sm" onClick={() => uploadFile({ type: 'option', index: i }, 'audio/*,video/*,image/*')} disabled={uploading}>📤</button>
                    <button type="button" className="btn-icon-sm btn-danger-sm" onClick={() => removeOption(i)}>✕</button>
                  </div>
                ))}
                <button type="button" className="btn-add-option" onClick={addOption}>+ Thêm tùy chọn</button>
              </div>
            </div>
          )}

          <div className="form-actions">
            <button type="button" className="btn btn-secondary" onClick={onClose}>Hủy</button>
            <button type="submit" className="btn btn-primary" disabled={saving}>
              {saving ? '⏳ Đang lưu...' : '💾 Lưu'}
            </button>
          </div>
        </form>

        {/* File Browser Modal */}
        {browseTarget && (
          <FileBrowserModal
            onSelect={(filePath) => {
              if (browseTarget === 'media') {
                set('media', filePath);
              } else if (browseTarget === 'audio') {
                set('audio', filePath);
              } else if (browseTarget.type === 'option') {
                updateOption(browseTarget.index, 'media', filePath);
              }
              setBrowseTarget(null);
            }}
            onClose={() => setBrowseTarget(null)}
          />
        )}
      </div>
    </div>
  );
}

// --------------------------------------------------
// MODAL: Xác nhận Xóa
// --------------------------------------------------
function DeleteModal({ pad, onConfirm, onClose }) {
  const [deleting, setDeleting] = useState(false);
  const handleDelete = async () => {
    setDeleting(true);
    await onConfirm(pad.id);
    setDeleting(false);
  };
  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal-content modal-sm" onClick={e => e.stopPropagation()}>
        <div className="confirm-body">
          <div className="confirm-icon">🗑️</div>
          <h3>Xác nhận xóa</h3>
          <p>Bạn có chắc muốn xóa nút <strong>"{pad.label}"</strong>?</p>
          <p className="text-muted">Hành động này không thể hoàn tác.</p>
        </div>
        <div className="form-actions">
          <button className="btn btn-secondary" onClick={onClose}>Hủy</button>
          <button className="btn btn-danger" onClick={handleDelete} disabled={deleting}>
            {deleting ? '⏳...' : '🗑️ Xóa'}
          </button>
        </div>
      </div>
    </div>
  );
}

// --------------------------------------------------
// GIAO DIỆN 1: MÀN HÌNH ĐIỀU KHIỂN SOUNDBOARD
// --------------------------------------------------
function AdminBoard() {
  const [pads, setPads] = useState([]);
  const [selectedOptions, setSelectedOptions] = useState({});
  const [editMode, setEditMode] = useState(false);
  const [showForm, setShowForm] = useState(false);
  const [editingPad, setEditingPad] = useState(null);
  const [deletingPad, setDeletingPad] = useState(null);
  const [loading, setLoading] = useState(true);
  const [volume, setVolume] = useState(100);

  const handleVolumeChange = (val) => {
    setVolume(val);
    socket.emit('set-volume', val / 100);
  };

  const fetchPads = useCallback(async () => {
    try {
      const res = await fetch(`${API}/pads`);
      setPads(await res.json());
    } catch (err) { console.error('Lỗi tải pads:', err); }
    finally { setLoading(false); }
  }, []);

  useEffect(() => {
    fetchPads();
    socket.on('pads-updated', (data) => setPads(data));
    return () => socket.off('pads-updated');
  }, [fetchPads]);

  // CRUD handlers
  const handleSave = async (padData) => {
    try {
      if (editingPad) {
        await fetch(`${API}/pads/${editingPad.id}`, {
          method: 'PUT', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(padData)
        });
      } else {
        await fetch(`${API}/pads`, {
          method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(padData)
        });
      }
      await fetchPads();
    } catch (err) { console.error('Lỗi lưu:', err); }
    setShowForm(false);
    setEditingPad(null);
  };

  const handleDelete = async (id) => {
    try {
      await fetch(`${API}/pads/${id}`, { method: 'DELETE' });
      await fetchPads();
    } catch (err) { console.error('Lỗi xóa:', err); }
    setDeletingPad(null);
  };

  const triggerPad = (pad) => {
    if (editMode) return;
    let finalPad = { ...pad };
    if (pad.options) {
      finalPad.media = selectedOptions[pad.id] || pad.options[0].media;
    }
    socket.emit('trigger-sound', finalPad);
  };

  if (loading) {
    return (
      <div className="admin-container">
        <div className="loading-spinner">
          <div className="spinner" />
          <p>Đang tải soundboard...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="admin-container">
      <div className="admin-header">
        <h1>Studio Soundboard</h1>
        <p>Bảng điều khiển hậu kỳ trực tiếp</p>
        <div className="header-controls">
          <button className={`btn-mode ${editMode ? 'active' : ''}`} onClick={() => setEditMode(!editMode)}>
            {editMode ? '🔧 Chế độ quản lý' : '🎛️ Chế độ vận hành'}
          </button>
          <div className="volume-control">
            <span className="volume-icon">
              {volume === 0 ? '🔇' : volume < 30 ? '🔈' : volume < 70 ? '🔉' : '🔊'}
            </span>
            <input
              type="range"
              className="volume-slider"
              min="0" max="100"
              value={volume}
              onChange={(e) => handleVolumeChange(Number(e.target.value))}
            />
            <span className="volume-value">{volume}%</span>
          </div>
        </div>
      </div>

      <div className="soundboard-grid">
        {pads.map(pad => (
          <div key={pad.id} className="pad-wrapper">
            <button
              className={`pad-button ${pad.colorClass} ${editMode ? 'edit-mode' : ''}`}
              onClick={() => editMode ? setEditingPad(pad) || setShowForm(true) : triggerPad(pad)}
              style={{ height: pad.options ? '115px' : '160px' }}
            >
              <span className="pad-icon">{pad.icon}</span>
              <span>{pad.label}</span>
              {editMode && (
                <div className="pad-edit-overlay">
                  <span className="edit-badge">✏️ Sửa</span>
                </div>
              )}
            </button>
            {pad.options && !editMode && (
              <select className="pad-select"
                value={selectedOptions[pad.id] || pad.options[0]?.media}
                onChange={(e) => setSelectedOptions(p => ({ ...p, [pad.id]: e.target.value }))}
                onClick={(e) => e.stopPropagation()}>
                {pad.options.map((opt, idx) => (
                  <option key={idx} value={opt.media}>{opt.label}</option>
                ))}
              </select>
            )}
            {editMode && (
              <button className="btn-delete-pad" onClick={(e) => { e.stopPropagation(); setDeletingPad(pad); }}>
                🗑️ Xóa
              </button>
            )}
          </div>
        ))}

        {/* Nút thêm mới - chỉ hiện khi ở chế độ quản lý */}
        {editMode && (
          <div className="pad-wrapper">
            <button className="pad-button pad-add" onClick={() => { setEditingPad(null); setShowForm(true); }}>
              <span className="pad-icon">➕</span>
              <span>Thêm nút mới</span>
            </button>
          </div>
        )}
      </div>

      <footer className="admin-footer">
        Được phát triển bởi FabLab - Trường Đại học Quốc tế Miền Đông
      </footer>

      {/* Modals */}
      {showForm && (
        <PadFormModal
          pad={editingPad}
          onSave={handleSave}
          onClose={() => { setShowForm(false); setEditingPad(null); }}
        />
      )}
      {deletingPad && (
        <DeleteModal
          pad={deletingPad}
          onConfirm={handleDelete}
          onClose={() => setDeletingPad(null)}
        />
      )}
    </div>
  );
}

// --------------------------------------------------
// GIAO DIỆN 2: MÀN HÌNH TRÌNH CHIẾU (CHIẾU LÊN TIVI/MÁY CHIẾU)
// --------------------------------------------------
function DisplayScreen() {
  const [displayData, setDisplayData] = useState(null);
  const [started, setStarted] = useState(false);
  const [volume, setVolume] = useState(1);
  const [transition, setTransition] = useState('idle'); // 'idle' | 'exit' | 'enter'
  const [sceneKey, setSceneKey] = useState(0);

  useEffect(() => {
    let currentSound = null;

    socket.on('play-action', (data) => {
      // Nút CLEAR: hiệu ứng thoát rồi xóa
      if (data.type === 'clear') {
        setTransition('exit');
        setTimeout(() => {
          setDisplayData(null);
          setTransition('idle');
          if (currentSound) currentSound.stop();
        }, 400);
        return;
      }

      // Hiệu ứng thoát nội dung cũ → chờ → hiệu ứng vào nội dung mới
      setTransition('exit');
      setTimeout(() => {
        setDisplayData(data);
        setSceneKey(k => k + 1);
        setTransition('enter');

        // Phát âm thanh
        if (['correct', 'wrong', 'sound'].includes(data.type) && data.media) {
          if (currentSound) currentSound.stop();
          currentSound = new Howl({ src: [mediaUrl(data.media)], html5: true });
          currentSound.play();
        }
        if (data.type === 'image-sound' && data.audio) {
          if (currentSound) currentSound.stop();
          currentSound = new Howl({ src: [mediaUrl(data.audio)], html5: true });
          currentSound.play();
        }

        // Reset về idle sau khi animation kết thúc
        setTimeout(() => setTransition('idle'), 800);
      }, 300);
    });

    socket.on('volume-changed', (vol) => {
      setVolume(vol);
      Howler.volume(vol);
      const videoEl = document.querySelector('.display-container video');
      if (videoEl) videoEl.volume = vol;
    });

    return () => {
      socket.off('play-action');
      socket.off('volume-changed');
      if (currentSound) currentSound.stop();
    };
  }, []);

  // Chọn class transition dựa trên loại nội dung
  const getTransitionClass = () => {
    if (transition === 'exit') return 'scene-exit';
    if (transition === 'enter' && displayData) {
      const typeMap = {
        video: 'scene-enter-zoom',
        slide: 'scene-enter-slide',
        'image-sound': 'scene-enter-slide',
        correct: 'scene-enter-pop',
        wrong: 'scene-enter-shake',
        sound: 'scene-enter-pop',
      };
      return typeMap[displayData.type] || 'scene-enter-fade';
    }
    return '';
  };

  const renderContent = () => {
    if (!started) {
      return (
        <div style={{ width: '100%', height: '100%', display: 'flex', justifyContent: 'center', alignItems: 'center', cursor: 'pointer' }} onClick={() => setStarted(true)}>
          <h1 className="display-waiting">Nhấp chuột vào màn hình này 1 lần để kích hoạt âm thanh & video</h1>
        </div>
      );
    }

    if (!displayData) return <h1 className="display-waiting">Đang chờ tín hiệu...</h1>;

    if (displayData.type === 'video') {
      return (
        <video
          key={sceneKey}
          src={mediaUrl(displayData.media)}
          autoPlay
          controls={false}
          className="display-media"
          ref={el => { if (el) el.volume = volume; }}
        />
      );
    }

    if (displayData.type === 'slide' || displayData.type === 'image-sound') {
      return (
        <img
          key={sceneKey}
          src={mediaUrl(displayData.media)}
          alt="slide"
          className="display-media"
        />
      );
    }

    // Mặc định là hiển thị chữ
    return (
      <div key={sceneKey} className="display-text-wrapper">
        <h1 className={`display-text ${displayData.type === 'correct' ? 'correct' : ''} ${displayData.type === 'wrong' ? 'wrong' : ''}`}>
          {displayData.text}
        </h1>
      </div>
    );
  };

  return (
    <div className="display-container">
      <div className={`scene-layer ${getTransitionClass()}`}>
        {renderContent()}
      </div>
    </div>
  );
}

// --------------------------------------------------
// APP CHÍNH: QUYẾT ĐỊNH HIỂN THỊ TRANG NÀO
// --------------------------------------------------
export default function App() {
  const isDisplayMode = window.location.pathname === '/display';

  return (
    <div className="App">
      {isDisplayMode ? <DisplayScreen /> : <AdminBoard />}
    </div>
  );
}