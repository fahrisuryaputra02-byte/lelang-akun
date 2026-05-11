const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const path = require('path');

const app = express();
const server = http.createServer(app);
const io = new Server(server);

// KONFIGURASI DATABASE SIMULASI (Ganti dengan MongoDB untuk produksi)
let auction = {
    id: "AUC-001",
    itemName: "Genshin Impact AR 60 - Full Archon (25 Bintang 5)",
    currentBid: 1500000,
    highestBidder: "Rivaldi_Gamer",
    endTime: Date.now() + (1 * 60 * 60 * 1000), // 1 jam dari sekarang
    minIncrement: 50000,
    escrowStatus: "AWAITING_PAYMENT", // AWAITING_PAYMENT, HELD_BY_ADMIN, RELEASED
    history: []
};

app.use(express.static(path.join(__dirname, 'public')));

io.on('connection', (socket) => {
    // Kirim data awal ke user yang baru join
    socket.emit('init', auction);

    // Fitur Bidding
    socket.on('placeBid', (data) => {
        const now = Date.now();
        const bidAmount = parseInt(data.amount);

        // Validasi: Harus lebih tinggi dari bid sekarang + kelipatan minimal
        if (bidAmount >= (auction.currentBid + auction.minIncrement)) {
            if (now < auction.endTime) {
                auction.currentBid = bidAmount;
                auction.highestBidder = data.username || "Anonymous";
                
                // Tambah ke riwayat
                auction.history.unshift({
                    bidder: auction.highestBidder,
                    amount: bidAmount,
                    time: new Date().toLocaleTimeString()
                });

                // LOGIKA AUTO-EXTENSION (Anti-Sniping)
                // Jika bid masuk di 30 detik terakhir, tambah 1 menit
                const timeLeft = auction.endTime - now;
                if (timeLeft <= 30000) {
                    auction.endTime += 60000;
                    io.emit('timeExtended', auction.endTime);
                }

                io.emit('updateAuction', auction);
            }
        } else {
            socket.emit('errorMsg', `Bid minimal adalah Rp ${(auction.currentBid + auction.minIncrement).toLocaleString()}`);
        }
    });

    // FITUR ESCROW (KHUSUS ADMIN)
    socket.on('adminAction', (action) => {
        if (action === 'CONFIRM_ESCROW') {
            auction.escrowStatus = "HELD_BY_ADMIN";
        } else if (action === 'RELEASE_PAYMENT') {
            auction.escrowStatus = "RELEASED";
        }
        io.emit('updateAuction', auction);
    });
});

const PORT = process.env.PORT || 3000;
server.listen(PORT, () => {
    console.log(`Server aktif di port ${PORT}`);
});