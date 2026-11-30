import os
import struct
import sys
from PySide6.QtCore import Qt, QRectF, QPointF, QBuffer, QIODevice
from PySide6.QtGui import (
    QGuiApplication, QImage, QPainter, QPainterPath,
    QLinearGradient, QRadialGradient, QColor, QPen, QFont
)


def render_icon(size: int) -> QImage:
    # Render at 4x supersampling for crisp anti-aliased edges
    ss = max(512, size * 2)
    img = QImage(ss, ss, QImage.Format_ARGB32_Premultiplied)
    img.fill(Qt.transparent)

    p = QPainter(img)
    p.setRenderHint(QPainter.Antialiasing, True)
    p.setRenderHint(QPainter.TextAntialiasing, True)
    p.setRenderHint(QPainter.SmoothPixmapTransform, True)

    s = float(ss)
    pad = s * 0.065
    card = QRectF(pad, pad, s - 2 * pad, s - 2 * pad)
    radius = s * 0.225

    # Soft outer drop shadow
    for i in range(6):
        alpha = int(14 - i * 2)
        spread = s * (0.008 + i * 0.004)
        sh_rect = card.adjusted(-spread * 0.4, spread * 0.6, spread * 0.4, spread * 1.1)
        sh_path = QPainterPath()
        sh_path.addRoundedRect(sh_rect, radius + spread * 0.3, radius + spread * 0.3)
        p.fillPath(sh_path, QColor(15, 45, 95, alpha))

    # Main squircle body with sky-blue to cobalt gradient
    body_path = QPainterPath()
    body_path.addRoundedRect(card, radius, radius)

    bg_grad = QLinearGradient(card.topLeft(), card.bottomRight())
    bg_grad.setColorAt(0.0, QColor("#53BEFF"))
    bg_grad.setColorAt(0.48, QColor("#2F97F4"))
    bg_grad.setColorAt(1.0, QColor("#1D6FE2"))
    p.fillPath(body_path, bg_grad)

    # Subtle glossy top highlight
    glow = QRadialGradient(QPointF(s * 0.32, s * 0.16), s * 0.58)
    glow.setColorAt(0.0, QColor(255, 255, 255, 72))
    glow.setColorAt(0.6, QColor(255, 255, 255, 10))
    glow.setColorAt(1.0, QColor(255, 255, 255, 0))
    p.fillPath(body_path, glow)

    # Crisp inner glass border
    p.setPen(QPen(QColor(255, 255, 255, 95), s * 0.012))
    p.drawPath(body_path)

    # Frosted top display screen (showing "√π" / math curve aesthetic)
    inner_x = card.left() + card.width() * 0.11
    inner_w = card.width() * 0.78
    scr_y = card.top() + card.height() * 0.125
    scr_h = card.height() * 0.255
    scr_rect = QRectF(inner_x, scr_y, inner_w, scr_h)
    scr_path = QPainterPath()
    scr_path.addRoundedRect(scr_rect, s * 0.06, s * 0.06)

    scr_grad = QLinearGradient(scr_rect.topLeft(), scr_rect.bottomLeft())
    scr_grad.setColorAt(0.0, QColor(255, 255, 255, 242))
    scr_grad.setColorAt(1.0, QColor(235, 245, 255, 232))
    p.fillPath(scr_path, scr_grad)

    # Screen math symbol "f(x)" / "√π" neatly right-aligned like a real scientific calculator
    p.setPen(QColor("#1A66D4"))
    font = QFont("Segoe UI", int(scr_h * 0.54))
    font.setBold(True)
    p.setFont(font)
    p.drawText(scr_rect.adjusted(s * 0.03, 0, -s * 0.035, 0), Qt.AlignVCenter | Qt.AlignRight, "√π")

    # Small subtle indicator dots on left of screen
    p.setPen(Qt.NoPen)
    p.setBrush(QColor("#3FA9F5"))
    p.drawEllipse(QPointF(scr_rect.left() + s * 0.048, scr_rect.center().y()), s * 0.016, s * 0.016)
    p.setBrush(QColor(63, 169, 245, 110))
    p.drawEllipse(QPointF(scr_rect.left() + s * 0.095, scr_rect.center().y()), s * 0.016, s * 0.016)

    # 3x2 Modular Tactile Key Matrix below screen
    grid_top = scr_rect.bottom() + card.height() * 0.085
    grid_h = card.bottom() - grid_top - card.height() * 0.11
    gap = card.width() * 0.055
    cols = 3
    rows = 2
    key_w = (inner_w - gap * (cols - 1)) / cols
    key_h = (grid_h - gap * (rows - 1)) / rows
    key_r = s * 0.055

    # Keys: [+, −, ×] on top row; [÷, = (wide 2-col accent pill!)] on bottom row
    keys = [
        (0, 0, 1, "+", False),
        (1, 0, 1, "−", False),
        (2, 0, 1, "×", False),
        (0, 1, 1, "÷", False),
        (1, 1, 2, "=", True),
    ]

    for c, r, span, label, is_accent in keys:
        kx = inner_x + c * (key_w + gap)
        ky = grid_top + r * (key_h + gap)
        kw = key_w * span + gap * (span - 1)
        kr = QRectF(kx, ky, kw, key_h)
        kp = QPainterPath()
        kp.addRoundedRect(kr, key_r, key_r)

        # Subtle key bottom shadow
        sh = QPainterPath()
        sh.addRoundedRect(kr.translated(0, s * 0.012), key_r, key_r)
        p.fillPath(sh, QColor(10, 40, 100, 58))

        if is_accent:
            # Luminous warm-amber / crisp-white-glow primary '=' key
            ag = QLinearGradient(kr.topLeft(), kr.bottomRight())
            ag.setColorAt(0.0, QColor("#FFE066"))
            ag.setColorAt(1.0, QColor("#FFAA2B"))
            p.fillPath(kp, ag)
            p.setPen(QColor("#1A3560"))
        else:
            kg = QLinearGradient(kr.topLeft(), kr.bottomLeft())
            kg.setColorAt(0.0, QColor(255, 255, 255, 238))
            kg.setColorAt(1.0, QColor(232, 244, 255, 218))
            p.fillPath(kp, kg)
            p.setPen(QColor("#1E7AE0"))

        kf = QFont("Segoe UI", int(key_h * (0.58 if is_accent else 0.56)))
        kf.setBold(True)
        p.setFont(kf)
        p.drawText(kr.adjusted(0, -s * 0.008, 0, 0), Qt.AlignCenter, label)

    p.end()

    if size != ss:
        return img.scaled(size, size, Qt.KeepAspectRatio, Qt.SmoothTransformation)
    return img


def qimage_to_png_bytes(img: QImage) -> bytes:
    buf = QBuffer()
    buf.open(QIODevice.WriteOnly)
    img.save(buf, "PNG")
    return bytes(buf.data())


def save_ico(out_path: str, sizes=(256, 128, 64, 48, 32, 16)):
    entries = []
    for sz in sizes:
        png_data = qimage_to_png_bytes(render_icon(sz))
        entries.append((sz, png_data))

    header = struct.pack("<HHH", 0, 1, len(entries))
    offset = 6 + 16 * len(entries)
    dir_bytes = bytearray()
    img_bytes = bytearray()

    for sz, png in entries:
        w = 0 if sz >= 256 else sz
        h = 0 if sz >= 256 else sz
        dir_bytes += struct.pack("<BBBBHHII", w, h, 0, 0, 1, 32, len(png), offset)
        img_bytes += png
        offset += len(png)

    with open(out_path, "wb") as f:
        f.write(header + dir_bytes + img_bytes)


if __name__ == "__main__":
    app = QGuiApplication(sys.argv)
    base_dir = os.path.dirname(os.path.abspath(__file__))
    ico_path = os.path.join(base_dir, "app.ico")
    save_ico(ico_path)
    print("Generated ICO:", ico_path, os.path.getsize(ico_path), "bytes")

    if len(sys.argv) > 1:
        preview_path = sys.argv[1]
        render_icon(256).save(preview_path, "PNG")
        print("Saved preview:", preview_path)
