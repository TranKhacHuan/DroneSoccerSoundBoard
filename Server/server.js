const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const cors = require('cors');
const fs = require('fs');
const path = require('path');
const multer = require('multer');

const app = express();
app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

const PADS_FILE = path.join(__dirname, 'pads.json');
const UPLOAD_DIR = path.join(__dirname, 'public', 'assets');

// Đảm bảo thư mục upload tồn tại
if (!fs.existsSync(UPLOAD_DIR)) {
  fs.mkdirSync(UPLOAD_DIR, { recursive: true });
}

// --------------------------------------------------
// HELPER: Đọc / Ghi file pads.json
// --------------------------------------------------
function readPads() {
  try {
    return JSON.parse(fs.readFileSync(PADS_FILE, 'utf-8'));
  } catch { return []; }
}

function writePads(pads) {
  fs.writeFileSync(PADS_FILE, JSON.stringify(pads, null, 2), 'utf-8');
}

function generateId() {
  return Date.now().toString(36) + Math.random().toString(36).substr(2, 6);
}

// --------------------------------------------------
// API: Liệt kê file media trong thư mục public
// --------------------------------------------------
const MEDIA_EXTENSIONS = ['.mp3', '.ogg', '.wav', '.m4a', '.mp4', '.webm', '.mov', '.avi', '.png', '.jpg', '.jpeg', '.gif', '.svg', '.webp'];

function scanMediaFiles(dir, baseDir, results = []) {
  try {
    const entries = fs.readdirSync(dir, { withFileTypes: true });
    for (const entry of entries) {
      const fullPath = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        scanMediaFiles(fullPath, baseDir, results);
      } else {
        const ext = path.extname(entry.name).toLowerCase();
        if (MEDIA_EXTENSIONS.includes(ext)) {
          const relativePath = '/' + path.relative(baseDir, fullPath).replace(/\\/g, '/');
          const stats = fs.statSync(fullPath);
          let fileType = 'other';
          if (['.mp3', '.ogg', '.wav', '.m4a'].includes(ext)) fileType = 'audio';
          else if (['.mp4', '.webm', '.mov', '.avi'].includes(ext)) fileType = 'video';
          else if (['.png', '.jpg', '.jpeg', '.gif', '.svg', '.webp'].includes(ext)) fileType = 'image';
          results.push({
            name: entry.name,
            path: relativePath,
            type: fileType,
            size: stats.size,
            folder: '/' + path.relative(baseDir, dir).replace(/\\/g, '/'),
          });
        }
      }
    }
  } catch (err) { /* bỏ qua lỗi đọc thư mục */ }
  return results;
}

app.get('/api/media-files', (req, res) => {
  const publicDir = path.join(__dirname, 'public');
  const files = scanMediaFiles(publicDir, publicDir);
  res.json(files);
});

// --------------------------------------------------
// API: Upload file media từ máy tính
// --------------------------------------------------
const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    // Cho phép upload vào subfolder (VD: teams-Intro)
    const subfolder = req.body.subfolder || '';
    const dest = subfolder ? path.join(UPLOAD_DIR, subfolder) : UPLOAD_DIR;
    if (!fs.existsSync(dest)) {
      fs.mkdirSync(dest, { recursive: true });
    }
    cb(null, dest);
  },
  filename: (req, file, cb) => {
    // Giữ tên gốc, thay khoảng trắng bằng gạch dưới
    const safeName = file.originalname.replace(/\s+/g, '_');
    // Nếu file trùng tên, thêm timestamp
    const dest = req.body.subfolder ? path.join(UPLOAD_DIR, req.body.subfolder) : UPLOAD_DIR;
    const fullPath = path.join(dest, safeName);
    if (fs.existsSync(fullPath)) {
      const ext = path.extname(safeName);
      const base = path.basename(safeName, ext);
      cb(null, `${base}_${Date.now()}${ext}`);
    } else {
      cb(null, safeName);
    }
  }
});

const upload = multer({
  storage,
  limits: { fileSize: 200 * 1024 * 1024 }, // Tối đa 200MB
  fileFilter: (req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    if (MEDIA_EXTENSIONS.includes(ext)) {
      cb(null, true);
    } else {
      cb(new Error('Loại file không được hỗ trợ: ' + ext));
    }
  }
});

app.post('/api/upload', upload.single('file'), (req, res) => {
  if (!req.file) {
    return res.status(400).json({ error: 'Không có file nào được upload' });
  }
  const subfolder = req.body.subfolder || '';
  const relativePath = subfolder
    ? `/assets/${subfolder}/${req.file.filename}`
    : `/assets/${req.file.filename}`;
  console.log('Upload thành công:', relativePath);
  res.json({
    success: true,
    path: relativePath,
    name: req.file.filename,
    size: req.file.size,
  });
});

// --------------------------------------------------
// REST API: CRUD cho Pads
// --------------------------------------------------

// GET - Lấy tất cả pads
app.get('/api/pads', (req, res) => {
  res.json(readPads());
});

// POST - Tạo pad mới
app.post('/api/pads', (req, res) => {
  const pads = readPads();
  const newPad = { ...req.body, id: generateId() };
  pads.push(newPad);
  writePads(pads);
  io.emit('pads-updated', pads); // Thông báo tất cả client
  res.status(201).json(newPad);
});

// PUT - Cập nhật pad
app.put('/api/pads/:id', (req, res) => {
  const pads = readPads();
  const idx = pads.findIndex(p => p.id === req.params.id);
  if (idx === -1) return res.status(404).json({ error: 'Không tìm thấy pad' });
  pads[idx] = { ...req.body, id: req.params.id };
  writePads(pads);
  io.emit('pads-updated', pads);
  res.json(pads[idx]);
});

// DELETE - Xóa pad
app.delete('/api/pads/:id', (req, res) => {
  let pads = readPads();
  const idx = pads.findIndex(p => p.id === req.params.id);
  if (idx === -1) return res.status(404).json({ error: 'Không tìm thấy pad' });
  pads.splice(idx, 1);
  writePads(pads);
  io.emit('pads-updated', pads);
  res.status(204).send();
});

// PUT - Sắp xếp lại thứ tự pads
app.put('/api/pads-reorder', (req, res) => {
  const { orderedIds } = req.body;
  const pads = readPads();
  const reordered = orderedIds.map(id => pads.find(p => p.id === id)).filter(Boolean);
  writePads(reordered);
  io.emit('pads-updated', reordered);
  res.json(reordered);
});

// --------------------------------------------------
// SOCKET.IO: Realtime communication
// --------------------------------------------------
const server = http.createServer(app);

const io = new Server(server, {
  cors: {
    origin: "*", // Cho phép mọi thiết bị trong mạng LAN kết nối
    methods: ["GET", "POST"]
  }
});

io.on('connection', (socket) => {
  console.log('Có thiết bị mới kết nối:', socket.id);

  // Lắng nghe tín hiệu có tên là 'trigger-sound' từ React
  socket.on('trigger-sound', (data) => {
    console.log('Nhận lệnh:', data);

    // Gửi tín hiệu 'play-action' tới TẤT CẢ các thiết bị khác (trừ người gửi)
    socket.broadcast.emit('play-action', data);
  });

  // Điều chỉnh âm lượng từ Admin → Display
  socket.on('set-volume', (vol) => {
    console.log('Âm lượng:', Math.round(vol * 100) + '%');
    socket.broadcast.emit('volume-changed', vol);
  });

  socket.on('disconnect', () => {
    console.log('Thiết bị đã ngắt kết nối:', socket.id);
  });
});

// Chạy server ở port 3001
server.listen(3001, () => {
  console.log('Server đang chạy trên port 3001 !!!!!!');
});