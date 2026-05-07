import React, { useEffect, useState } from 'react';
import { io } from 'socket.io-client';
import { Howl } from 'howler';
import './App.css'; // Đảm bảo import CSS giao diện mới

// Kết nối tới Server Node.js. Dùng window.location.hostname để tự động nhận diện IP LAN
const socket = io(`http://${window.location.hostname}:3001`);

// --------------------------------------------------
// CẤU HÌNH CÁC NÚT BẤM (PADS) TRÊN SOUNDBOARD
// Thêm bớt nút bấm dễ dàng bằng cách thêm vào mảng này
// --------------------------------------------------
const PADS = [
  { id: 'correct', type: 'correct', text: 'CHÍNH XÁC!', label: 'Đúng', icon: '✅', colorClass: 'pad-correct', media: 'https://actions.google.com/sounds/v1/cartoon/clang_and_wobble.ogg' },
  { id: 'wrong', type: 'wrong', text: 'SAI RỒI!', label: 'Sai', icon: '❌', colorClass: 'pad-wrong', media: 'https://actions.google.com/sounds/v1/cartoon/slide_whistle_to_drum_bump.ogg' },
  { id: 'applause', type: 'sound', text: 'VỖ TAY!', label: 'Vỗ tay', icon: '👏', colorClass: 'pad-correct', media: 'https://actions.google.com/sounds/v1/crowds/light_applause.ogg' },
  { id: 'laugh', type: 'sound', text: 'HAHAHA!', label: 'Tiếng cười', icon: '😂', colorClass: 'pad-slide', media: 'https://actions.google.com/sounds/v1/human_voices/human_laugh_01.ogg' },
  { id: 'slide1', type: 'slide', text: '', label: 'Chiếu Slide 1', icon: '📽️', colorClass: 'pad-slide', media: '/slide1.png' },
  { id: 'video1', type: 'video', text: '', label: 'Phát Video Intro', icon: '🎬', colorClass: 'pad-video', media: '/assets/Intro-Drone.mp4' },
  {
    id: 'team-intro', type: 'video', text: '', label: 'Teams Intro', icon: '🎬', colorClass: 'pad-video',
    options: [
      { label: 'Team 1 ', media: '/assets/Intro-Drone-1.mp4' },
      { label: 'Team 2 ', media: '//assets/Intro-Drone-2.mp4' },
      { label: 'Team 3 ', media: '/assets/Intro-Drone-3.mp4' },
      { label: 'Team 4 ', media: '/assets/Intro-Drone-4.mp4' },
      { label: 'Team 5 ', media: '//assets/Intro-Drone-5.mp4' },
      { label: 'Team 6 ', media: '//assets/Intro-Drone-6.mp4' },
      { label: 'Team 7 ', media: '//assets/Intro-Drone-7.mp4' },
      { label: 'Team 8 ', media: '//assets/Intro-Drone-8.mp4' },
      { label: 'Team 9 ', media: '/assets/Intro-Drone-9.mp4' },
      { label: 'Team 10 ', media: '//assets/Intro-Drone-10.mp4' },
      { label: 'Team 11 ', media: '/assets/Intro-Drone-11.mp4' },
      { label: 'Team 12 ', media: '//assets/Intro-Drone-12.mp4' },

    ]
  },
  { id: 'countdown', type: 'video', text: '', label: 'Đếm ngược 3s', icon: '⏱️', colorClass: 'pad-video', media: '/assets/Count-down.mp4' },
  { id: 'clear', type: 'clear', text: '', label: 'Tắt màn hình / Dừng', icon: '⏹️', colorClass: 'pad-clear', media: '' },
];

// --------------------------------------------------
// GIAO DIỆN 1: MÀN HÌNH ĐIỀU KHIỂN SOUNDBOARD
// --------------------------------------------------
function AdminBoard() {
  const [selectedOptions, setSelectedOptions] = useState({});

  const handleOptionChange = (padId, value) => {
    setSelectedOptions(prev => ({ ...prev, [padId]: value }));
  };

  const triggerPad = (pad) => {
    let finalPad = { ...pad };
    // Nếu nút này có dạng dropdown (options), lấy link media tương ứng
    if (pad.options) {
      finalPad.media = selectedOptions[pad.id] || pad.options[0].media;
    }
    // Bắn tín hiệu lên server kèm theo toàn bộ dữ liệu của pad (bao gồm cả media url)
    socket.emit('trigger-sound', finalPad);
  };

  return (
    <div className="admin-container">
      <div className="admin-header">
        <h1>Studio Soundboard</h1>
        <p>Bảng điều khiển hậu kỳ trực tiếp</p>
      </div>

      <div className="soundboard-grid">
        {PADS.map(pad => (
          <div key={pad.id} style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
            <button
              className={`pad-button ${pad.colorClass}`}
              onClick={() => triggerPad(pad)}
              style={{ height: pad.options ? '115px' : '160px', flex: 1 }}
            >
              <span className="pad-icon">{pad.icon}</span>
              <span>{pad.label}</span>
            </button>
            {pad.options && (
              <select
                className="pad-select"
                value={selectedOptions[pad.id] || pad.options[0].media}
                onChange={(e) => handleOptionChange(pad.id, e.target.value)}
                onClick={(e) => e.stopPropagation()}
              >
                {pad.options.map((opt, idx) => (
                  <option key={idx} value={opt.media}>{opt.label}</option>
                ))}
              </select>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}

// --------------------------------------------------
// GIAO DIỆN 2: MÀN HÌNH TRÌNH CHIẾU (CHIẾU LÊN TIVI/MÁY CHIẾU)
// --------------------------------------------------
function DisplayScreen() {
  const [displayData, setDisplayData] = useState(null);

  useEffect(() => {
    let currentSound = null;

    // Lắng nghe tín hiệu 'play-action' từ server gửi về
    socket.on('play-action', (data) => {
      // 1. Xử lý nút CLEAR
      if (data.type === 'clear') {
        setDisplayData(null);
        if (currentSound) currentSound.stop();
        return;
      }

      // 2. Hiển thị dữ liệu lên màn hình lớn
      setDisplayData(data);

      // 3. Xử lý phát âm thanh nếu là dạng text/sound
      if (['correct', 'wrong', 'sound'].includes(data.type) && data.media) {
        if (currentSound) currentSound.stop();
        currentSound = new Howl({ src: [data.media], html5: true });
        currentSound.play();
      }
    });

    // Dọn dẹp listener khi component unmount
    return () => {
      socket.off('play-action');
      if (currentSound) currentSound.stop();
    };
  }, []);

  const renderContent = () => {
    if (!displayData) return <h1 className="display-waiting">Đang chờ tín hiệu...</h1>;

    if (displayData.type === 'video') {
      return (
        <video
          src={displayData.media}
          autoPlay
          controls={false}
          style={{ width: '100vw', height: '100vh', objectFit: 'contain' }}
        />
      );
    }

    if (displayData.type === 'slide') {
      return (
        <img
          src={displayData.media}
          alt="slide"
          style={{ width: '100vw', height: '100vh', objectFit: 'contain' }}
        />
      );
    }

    // Mặc định là hiển thị chữ
    return (
      <div className="display-text-wrapper">
        <h1 className={`display-text ${displayData.type === 'correct' ? 'correct' : ''} ${displayData.type === 'wrong' ? 'wrong' : ''}`}>
          {displayData.text}
        </h1>
      </div>
    );
  };

  return (
    <div className="display-container">
      {renderContent()}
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