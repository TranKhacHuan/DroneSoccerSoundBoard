const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const cors = require('cors');

const app = express();
app.use(cors());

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

    socket.on('disconnect', () => {
        console.log('Thiết bị đã ngắt kết nối:', socket.id);
    });
});

// Chạy server ở port 3001
server.listen(3001, () => {
    console.log('Server Socket đang chạy tại http://localhost:3001');
});