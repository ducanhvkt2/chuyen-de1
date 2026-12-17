// =========================================================================
// [FILE: js/chatbot.js] Trợ lý AI Hỏi Đáp Nhạc Cụ Truyền Thống Việt Nam
// Kỹ thuật: Chuẩn hóa tiếng Việt + Khớp ý định (Intent) & Từ khóa có trọng số
// =========================================================================

(function () {
  // Chuẩn hóa chuỗi tiếng Việt: bỏ dấu, chuyển chữ thường
    function normalizeText(str) {
    return (str || '')
        .toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/đ/g, 'd')
        .replace(/[^a-z0-9\s']/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();
    }

  // Tìm các nhạc cụ được nhắc đến trong câu hỏi
    function findMentionedInstruments(normQuery) {
    if (typeof INSTRUMENTS === 'undefined') return [];
    const matches = [];

    INSTRUMENTS.forEach((inst, index) => {
        const nameNorm = normalizeText(inst.name);
        const altNorm = normalizeText(inst.altName);
        const idNorm = inst.id.replace(/-/g, ' ');

      // Các từ khóa nhận diện riêng cho từng nhạc cụ
        const aliases = [nameNorm, altNorm, idNorm];
        if (inst.id === 'dan-trung') aliases.push('trung', 'dan trung', 't rung', 'ong tre');
        if (inst.id === 'trong-cai') aliases.push('trong cai', 'trong dong', 'trong');
        if (inst.id === 'cong-chieng') aliases.push('cong', 'chieng', 'cong chieng');
        if (inst.id === 'sao-truc') aliases.push('sao', 'sao truc');
        if (inst.id === 'dan-bau') aliases.push('bau', 'doc huyen');
        if (inst.id === 'dan-tranh') aliases.push('tranh', 'thap luc');
        if (inst.id === 'dan-nguyet') aliases.push('nguyet', 'dan kim', 'kim');
        if (inst.id === 'dan-nhi') aliases.push('nhi', 'dan co');

        const matched = aliases.some((alias) => alias && normQuery.includes(alias));
        if (matched) {
        matches.push({ inst, index });
        }
    });

    return matches;
    }

  // Sinh câu trả lời dựa trên ý định người dùng
    function generateBotReply(rawQuery) {
    const q = normalizeText(rawQuery);
    const mentioned = findMentionedInstruments(q);

    // 1. Chào hỏi
    if (/^(xin chao|chao|hello|hi|hey)\b/.test(q)) {
        return {
        text: 'Xin chào! Mình là Trợ lý AI hỗ trợ tìm hiểu 8 nhạc cụ truyền thống Việt Nam. Bạn có thể hỏi mình về **cấu tạo**, **nguồn gốc**, **chất liệu**, **kỹ thuật chơi**, **so sánh 2 nhạc cụ**, hoặc nhờ mình **gợi ý nhạc cụ nên học tiếp theo**.',
        };
    }

    // 2. Hỏi danh sách 8 nhạc cụ
    if (q.includes('danh sach') || q.includes('co may nhac cu') || q.includes('nhung nhac cu nao') || q.includes('tat ca nhac cu')) {
        const list = INSTRUMENTS.map((i) => `• <strong>${i.name}</strong> (${i.category})`).join('<br>');
        return {
        text: `Hệ thống hiện có <strong>${INSTRUMENTS.length} nhạc cụ truyền thống</strong>:<br>${list}`,
        };
    }

    // 3. Hỏi theo vùng miền (Tây Nguyên, Bắc Bộ, Nam Bộ...)
    if (q.includes('tay nguyen') || q.includes('bac bo') || q.includes('nam bo') || q.includes('trung bo')) {
        const regionKey = q.includes('tay nguyen')
        ? 'tay nguyen'
        : q.includes('bac bo')
        ? 'bac bo'
        : q.includes('nam bo')
        ? 'nam bo'
        : 'trung bo';

        const found = INSTRUMENTS.filter((i) => normalizeText(i.region).includes(regionKey));
        if (found.length > 0) {
        const list = found.map((i) => `• <strong>${i.name}</strong> — ${i.region}`).join('<br>');
        return {
        text: `Các nhạc cụ tiêu biểu thuộc khu vực bạn hỏi:<br>${list}`,
        actionIndex: INSTRUMENTS.findIndex((i) => i.id === found[0].id),
        actionLabel: `Xem 3D ${found[0].name}`,
        };
        }
    }

    // 4. Hỏi về Di sản UNESCO
    if (q.includes('unesco') || q.includes('di san')) {
        const congChiengIdx = INSTRUMENTS.findIndex((i) => i.id === 'cong-chieng');
        return {
        text: 'Trong bộ 8 nhạc cụ, <strong>Không gian văn hóa Cồng Chiêng Tây Nguyên</strong> được UNESCO ghi danh là <em>Di sản văn hóa phi vật thể đại diện của nhân loại</em>. Ngoài ra Đàn Tranh, Đàn Nguyệt, Đàn Nhị cũng gắn liền với Đờn ca tài tử và Ca trù.',
        actionIndex: congChiengIdx >= 0 ? congChiengIdx : null,
        actionLabel: 'Mở mô hình Cồng Chiêng',
        };
    }

    // 5. Gợi ý lộ trình học tiếp theo dựa trên tiến độ hiện tại
    if (q.includes('goi y') || q.includes('nen hoc') || q.includes('tiep theo')) {
        const mastered = typeof state !== 'undefined' && state.masteredIds ? state.masteredIds : new Set();
        const nextIdx = INSTRUMENTS.findIndex((i) => !mastered.has(i.id));
        if (nextIdx === -1) {
        return {
            text: 'Tuyệt vời! Bạn đã đánh dấu hoàn tất cả 8 nhạc cụ. Bạn nên chuyển sang tab <strong>Trắc Nghiệm & Tiến Độ</strong> để kiểm tra lại kiến thức nhé.',
        };
        }
        return {
        text: `Dựa trên tiến độ hiện tại, mình gợi ý bạn tìm hiểu <strong>${nextInst.name}</strong> (${nextInst.category} - ${nextInst.region}). ${nextInst.shortDesc}.`,
        actionIndex: nextIdx,
        actionLabel: `Học ngay ${nextInst.name}`,
        };
    }

    // 6. So sánh 2 nhạc cụ
    if (mentioned.length >= 2) {
        const a = mentioned[0].inst;
        const b = mentioned[1].inst;
        return {
        text:
            `So sánh nhanh <strong>${a.name}</strong> và <strong>${b.name}</strong>:<br>` +
            `• <strong>Phân loại:</strong> ${a.name} (${a.category}) ↔ ${b.name} (${b.category})<br>` +
            `• <strong>Vùng văn hóa:</strong> ${a.region} ↔ ${b.region}<br>` +
            `• <strong>Chất liệu:</strong> ${a.materials} ↔ ${b.materials}`,
        actionIndex: mentioned[0].index,
        actionLabel: `Xem 3D ${a.name}`,
        };
    }

    // 7. Hỏi chi tiết về 1 nhạc cụ cụ thể
    if (mentioned.length === 1) {
        const { inst, index } = mentioned[0];

        if (q.includes('cau tao') || q.includes('bo phan') || q.includes('co che')) {
        return {
            text: `<strong>Cấu tạo của ${inst.name}:</strong> ${inst.structure}`,
            actionIndex: index,
            actionLabel: `Xem 3D ${inst.name}`,
            playSound: true,
        };
        }
        if (q.includes('chat lieu') || q.includes('lam bang') || q.includes('vat lieu')) {
        return {
            text: `<strong>Chất liệu chế tác ${inst.name}:</strong> ${inst.materials}.`,
            actionIndex: index,
            actionLabel: `Xem 3D ${inst.name}`,
        };
        }
        if (q.includes('nguon goc') || q.includes('van hoa') || q.includes('lich su') || q.includes('y nghia')) {
        return {
            text: `<strong>Giá trị văn hóa của ${inst.name}:</strong> ${inst.culture}`,
            actionIndex: index,
            actionLabel: `Xem 3D ${inst.name}`,
        };
        }
        if (q.includes('ky thuat') || q.includes('cach choi') || q.includes('dien tau')) {
        const techs = inst.techniques.map((t) => `• <strong>${t.name}:</strong> ${t.desc}`).join('<br>');
        return {
            text: `<strong>Kỹ thuật diễn tấu ${inst.name}:</strong><br>${techs}`,
            actionIndex: index,
            actionLabel: `Nghe thử ${inst.name}`,
            playSound: true,
        };
        }
        if (q.includes('am thanh') || q.includes('nghe') || q.includes('thang am')) {
        return {
            text: `<strong>Âm thanh & thang âm ${inst.name}:</strong> ${inst.scaleLabel}. ${inst.aiNote}`,
            actionIndex: index,
            actionLabel: `Nghe thang âm ${inst.name}`,
            playSound: true,
        };
        }

      // Tổng quan mặc định về nhạc cụ đó
        return {
        text:
            `<strong>${inst.name} (${inst.altName})</strong> — ${inst.category}.<br>` +
            `• <strong>Vùng văn hóa:</strong> ${inst.region}<br>` +
            `• <strong>Đặc trưng:</strong> ${inst.culture}`,
        actionIndex: index,
        actionLabel: `Mở mô hình 3D ${inst.name}`,
        playSound: false,
        };
    }

    // 8. Nếu người dùng hỏi về nhạc cụ đang chọn mà không nêu tên ("nhạc cụ này...")
    if (q.includes('nhac cu nay') || q.includes('cay dan nay') || q.includes('cai nay')) {
        const curIdx = typeof state !== 'undefined' ? state.selectedIndex : 0;
        const cur = INSTRUMENTS[curIdx];
        if (cur) {
        return {
            text: `Bạn đang xem <strong>${cur.name}</strong> (${cur.altName}).<br>• <strong>Cấu tạo:</strong> ${cur.structure}<br>• <strong>Không gian diễn xướng:</strong> ${cur.context}.`,
            actionIndex: curIdx,
            actionLabel: `Nghe thử ${cur.name}`,
            playSound: true,
        };
        }
    }

    // 9. Mặc định khi chưa hiểu rõ
    return {
        text: 'Mình chưa nhận diện rõ câu hỏi. Bạn thử hỏi cụ thể hơn nhé, ví dụ: <em>"Cấu tạo Đàn Bầu"</em>, <em>"Nhạc cụ nào ở Tây Nguyên?"</em>, <em>"So sánh Đàn Tranh và Đàn Nguyệt"</em> hoặc <em>"Gợi ý nhạc cụ nên học"</em>.',
    };
    }

  // Thêm tin nhắn vào khung chat
    function appendMessage(role, htmlContent, options = {}) {
    const body = document.getElementById('chatbot-messages');
    if (!body) return;

    const msgWrap = document.createElement('div');
    msgWrap.className = `chat-msg ${role === 'user' ? 'is-user' : 'is-bot'}`;

    const bubble = document.createElement('div');
    bubble.className = 'chat-bubble';
    bubble.innerHTML = htmlContent;

    if (role === 'bot' && typeof options.actionIndex === 'number' && options.actionIndex >= 0) {
        const actionBtn = document.createElement('button');
        actionBtn.type = 'button';
        actionBtn.className = 'chat-action-btn';
        actionBtn.innerHTML = `<i class="fa-solid ${options.playSound ? 'fa-volume-high' : 'fa-cube'}"></i> ${options.actionLabel || 'Xem mô hình 3D'}`;
        actionBtn.addEventListener('click', () => {
        if (typeof selectInstrument === 'function') {
            selectInstrument(options.actionIndex);
        }
        if (options.playSound && typeof playScaleSequence === 'function') {
            setTimeout(() => playScaleSequence(), 220);
        }
        });
        bubble.appendChild(actionBtn);
    }

    msgWrap.appendChild(bubble);
    body.appendChild(msgWrap);
    body.scrollTop = body.scrollHeight;
    }

    function handleUserSend(customText) {
    const input = document.getElementById('chatbot-input');
    const text = (typeof customText === 'string' ? customText : input?.value || '').trim();
    if (!text) return;

    appendMessage('user', text.replace(/</g, '&lt;').replace(/>/g, '&gt;'));
    if (input && typeof customText !== 'string') input.value = '';

    setTimeout(() => {
        const reply = generateBotReply(text);
        appendMessage('bot', reply.text, reply);
    }, 220);
    }

  // Khởi tạo sự kiện sau khi DOM tải xong
    window.addEventListener('DOMContentLoaded', () => {
    const toggleBtn = document.getElementById('chatbot-toggle');
    const closeBtn = document.getElementById('chatbot-close');
    const panel = document.getElementById('chatbot-panel');
    const form = document.getElementById('chatbot-form');
    const quickChips = document.querySelectorAll('.chat-quick-chip');

    if (!toggleBtn || !panel) return;

    toggleBtn.addEventListener('click', () => {
        panel.classList.toggle('is-open');
        if (panel.classList.contains('is-open')) {
        document.getElementById('chatbot-input')?.focus();
        }
    });

    closeBtn?.addEventListener('click', () => {
        panel.classList.remove('is-open');
    });

    form?.addEventListener('submit', (e) => {
        e.preventDefault();
        handleUserSend();
    });

    quickChips.forEach((chip) => {
        chip.addEventListener('click', () => {
        handleUserSend(chip.getAttribute('data-q') || chip.textContent);
        });
    });

    // Lời chào mở đầu
    appendMessage(
        'bot',
        'Xin chào! Mình là <strong>Trợ lý AI Nhạc Cụ Việt</strong>. Bạn muốn hỏi về cấu tạo, nguồn gốc, kỹ thuật chơi hay so sánh nhạc cụ nào?'
    );
    });
})();