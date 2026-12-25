"""
Dawn Survivor — MVP Asset Pipeline Generator
Generates:
  1. public/atlases/entities_albedo.png  (1024x1024 RGBA dark-gothic pixel art atlas)
  2. public/atlases/entities_normal.png  (1024x1024 RGBA tangent-space normal map)
  3. public/atlases/entities.json        (TexturePacker JSON + Three.js uvRect metadata)
  4. public/sfx/*.wav                    (6 procedural 44.1kHz 16-bit mono WAV effects)

Zero external dependencies (uses Python stdlib: zlib, struct, wave, math, random, json).
"""

import json
import math
import os
import random
import struct
import wave
import zlib
from pathlib import Path
from typing import Dict, List, Tuple

RGBA = Tuple[int, int, int, int]

TRANSPARENT: RGBA = (0, 0, 0, 0)


class PixelCanvas:
    def __init__(self, width: int, height: int, fill: RGBA = TRANSPARENT):
        self.width = width
        self.height = height
        self.pixels: List[RGBA] = [fill] * (width * height)

    def set(self, x: int, y: int, color: RGBA) -> None:
        if 0 <= x < self.width and 0 <= y < self.height:
            if color[3] == 255:
                self.pixels[y * self.width + x] = color
            elif color[3] > 0:
                dst = self.pixels[y * self.width + x]
                sa = color[3] / 255.0
                da = dst[3] / 255.0
                out_a = sa + da * (1.0 - sa)
                if out_a > 0:
                    r = int((color[0] * sa + dst[0] * da * (1.0 - sa)) / out_a)
                    g = int((color[1] * sa + dst[1] * da * (1.0 - sa)) / out_a)
                    b = int((color[2] * sa + dst[2] * da * (1.0 - sa)) / out_a)
                    self.pixels[y * self.width + x] = (r, g, b, int(out_a * 255))

    def get(self, x: int, y: int) -> RGBA:
        if 0 <= x < self.width and 0 <= y < self.height:
            return self.pixels[y * self.width + x]
        return TRANSPARENT

    def rect(self, x0: int, y0: int, w: int, h: int, color: RGBA) -> None:
        for y in range(y0, y0 + h):
            for x in range(x0, x0 + w):
                self.set(x, y, color)

    def circle(self, cx: float, cy: float, r: float, color: RGBA) -> None:
        r2 = r * r
        x_min = max(0, int(math.floor(cx - r)))
        x_max = min(self.width - 1, int(math.ceil(cx + r)))
        y_min = max(0, int(math.floor(cy - r)))
        y_max = min(self.height - 1, int(math.ceil(cy + r)))
        for y in range(y_min, y_max + 1):
            for x in range(x_min, x_max + 1):
                dx = (x + 0.5) - cx
                dy = (y + 0.5) - cy
                if dx * dx + dy * dy <= r2:
                    self.set(x, y, color)

    def ellipse(self, cx: float, cy: float, rx: float, ry: float, color: RGBA) -> None:
        if rx <= 0 or ry <= 0:
            return
        x_min = max(0, int(math.floor(cx - rx)))
        x_max = min(self.width - 1, int(math.ceil(cx + rx)))
        y_min = max(0, int(math.floor(cy - ry)))
        y_max = min(self.height - 1, int(math.ceil(cy + ry)))
        for y in range(y_min, y_max + 1):
            for x in range(x_min, x_max + 1):
                nx = ((x + 0.5) - cx) / rx
                ny = ((y + 0.5) - cy) / ry
                if nx * nx + ny * ny <= 1.0:
                    self.set(x, y, color)

    def line(self, x0: int, y0: int, x1: int, y1: int, color: RGBA, thickness: int = 1) -> None:
        dx = abs(x1 - x0)
        dy = abs(y1 - y0)
        sx = 1 if x0 < x1 else -1
        sy = 1 if y0 < y1 else -1
        err = dx - dy
        while True:
            if thickness <= 1:
                self.set(x0, y0, color)
            else:
                self.circle(x0 + 0.5, y0 + 0.5, thickness * 0.5, color)
            if x0 == x1 and y0 == y1:
                break
            e2 = 2 * err
            if e2 > -dy:
                err -= dy
                x0 += sx
            if e2 < dx:
                err += dx
                y0 += sy

    def add_outline(self, outline_color: RGBA) -> None:
        to_paint: List[Tuple[int, int]] = []
        for y in range(self.height):
            for x in range(self.width):
                if self.get(x, y)[3] == 0:
                    for nx, ny in ((x - 1, y), (x + 1, y), (x, y - 1), (x, y + 1)):
                        if 0 <= nx < self.width and 0 <= ny < self.height:
                            if self.get(nx, ny)[3] > 180:
                                to_paint.append((x, y))
                                break
        for x, y in to_paint:
            self.set(x, y, outline_color)

    def blit(self, src: "PixelCanvas", dst_x: int, dst_y: int) -> None:
        for y in range(src.height):
            for x in range(src.width):
                c = src.get(x, y)
                if c[3] > 0:
                    self.set(dst_x + x, dst_y + y, c)


def write_png(filepath: Path, canvas: PixelCanvas) -> None:
    w, h = canvas.width, canvas.height
    raw_rows = bytearray()
    for y in range(h):
        raw_rows.append(0)  # Filter type 0 (None)
        row_start = y * w
        for x in range(w):
            r, g, b, a = canvas.pixels[row_start + x]
            raw_rows.extend((r, g, b, a))

    compressed = zlib.compress(bytes(raw_rows), level=6)

    def chunk(tag: bytes, data: bytes) -> bytes:
        crc = zlib.crc32(tag + data) & 0xFFFFFFFF
        return struct.pack(">I", len(data)) + tag + data + struct.pack(">I", crc)

    ihdr = struct.pack(">IIBBBBB", w, h, 8, 6, 0, 0, 0)  # 8-bit RGBA
    png_bytes = b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", ihdr) + chunk(b"IDAT", compressed) + chunk(b"IEND", b"")
    filepath.write_bytes(png_bytes)


# ---------------------------------------------------------------------------
# Sprite Generators (14 MVP Assets)
# ---------------------------------------------------------------------------

def make_player_vesper(frame_idx: int, is_run: bool) -> PixelCanvas:
    """Vesper — Siege Arbalest: an angular hooded hunter with a red signal scarf."""
    c = PixelCanvas(32, 32)
    outline = (10, 14, 24, 255)
    cloak_shadow = (25, 34, 55, 255)
    cloak_dark = (43, 57, 84, 255)
    cloak_mid = (72, 94, 134, 255)
    steel = (156, 185, 224, 255)
    steel_hi = (211, 230, 255, 255)
    leather = (112, 62, 48, 255)
    scarf = (206, 48, 76, 255)
    scarf_hi = (255, 112, 128, 255)
    eye_glow = (125, 252, 255, 255)
    boot = (24, 28, 42, 255)

    bob = (1 if frame_idx == 1 else 0) if not is_run else (-1 if frame_idx in (1, 3) else 0)

    if not is_run:
        c.rect(11, 26, 4, 4, boot)
        c.rect(17, 26, 4, 4, boot)
    else:
        offsets = [(-2, 2), (0, 0), (2, -2), (0, 0)]
        lx, rx = offsets[frame_idx % 4]
        c.rect(11 + lx, 25, 4, 5, boot)
        c.rect(17 + rx, 25, 4, 5, boot)

    # Split mantle gives Vesper a narrow, fast silhouette.
    cape_flare = frame_idx % 2 if is_run else 0
    for y in range(13 + bob, 27 + bob):
        t = (y - (13 + bob)) / 14.0
        half_w = int(4 + t * (4 + cape_flare))
        c.rect(16 - half_w, y, half_w * 2, 1, cloak_shadow)
        c.set(16 - half_w, y, steel)
        c.set(16 + half_w - 1, y, cloak_dark)
        if t > 0.35:
            c.rect(16 - half_w + 2, y, max(1, (half_w - 2) * 2), 1, cloak_mid)

    # Shoulder guards, leather harness and a bright center buckle.
    c.rect(8, 13 + bob, 5, 5, cloak_dark)
    c.rect(19, 13 + bob, 5, 5, cloak_dark)
    c.rect(10, 14 + bob, 12, 9, cloak_shadow)
    c.rect(12, 15 + bob, 8, 7, cloak_mid)
    c.line(12, 14 + bob, 20, 21 + bob, leather, 2)
    c.rect(14, 20 + bob, 4, 3, steel)
    c.set(15, 21 + bob, eye_glow)
    c.rect(8, 16 + bob, 3, 4, steel)
    c.rect(21, 16 + bob, 3, 4, steel)

    # Red scarf and split tails flutter on the run cycle.
    c.rect(11, 12 + bob, 10, 2, scarf)
    c.set(12, 12 + bob, scarf_hi)
    if is_run:
        tail_x = 6 - (frame_idx % 2)
        c.line(11, 13 + bob, tail_x, 16 + bob + (frame_idx % 2), scarf, 2)
        c.line(20, 13 + bob, 24 + (frame_idx % 2), 15 + bob, scarf_hi, 1)

    # Face slit sits under a broad, layered hunter hood.
    c.rect(12, 8 + bob, 8, 5, (14, 18, 30, 255))
    c.rect(13, 10 + bob, 6, 2, (24, 30, 42, 255))
    c.rect(14, 10 + bob, 2, 1, eye_glow)
    c.rect(18, 10 + bob, 2, 1, eye_glow)
    c.rect(8, 7 + bob, 16, 2, cloak_shadow)
    c.rect(10, 5 + bob, 12, 2, cloak_mid)
    c.rect(12, 3 + bob, 8, 2, cloak_dark)
    c.rect(14, 2 + bob, 5, 1, steel)
    c.set(16, 1 + bob, steel_hi)

    c.add_outline(outline)
    return c


def make_player_kaelen(frame_idx: int, is_run: bool) -> PixelCanvas:
    """Kaelen — Storm Ascetic: an unhooded martial artist with a cyan topknot."""
    c = PixelCanvas(32, 32)
    outline = (10, 17, 27, 255)
    tunic_shadow = (19, 43, 59, 255)
    tunic_dark = (29, 64, 82, 255)
    tunic_mid = (48, 100, 119, 255)
    skin = (186, 128, 88, 255)
    skin_hi = (229, 175, 121, 255)
    hair = (24, 29, 43, 255)
    sash_gold = (221, 153, 28, 255)
    sash_hi = (255, 221, 104, 255)
    arc_cyan = (54, 235, 255, 255)
    wrap_boot = (32, 42, 55, 255)

    bob = (1 if frame_idx == 1 else 0) if not is_run else (-1 if frame_idx in (1, 3) else 0)

    if not is_run:
        c.rect(10, 25, 4, 5, wrap_boot)
        c.rect(18, 25, 4, 5, wrap_boot)
    else:
        offsets = [(-3, 3), (-1, 1), (3, -3), (1, -1)]
        lx, rx = offsets[frame_idx % 4]
        c.rect(10 + lx, 24, 4, 6, wrap_boot)
        c.rect(18 + rx, 24, 4, 6, wrap_boot)

    # Split martial tunic, kept light and narrow for his fast movement.
    for y in range(15 + bob, 25 + bob):
        t = (y - (15 + bob)) / 10.0
        half_w = int(4 + t * 2.5)
        c.rect(16 - half_w, y, half_w * 2, 1, tunic_shadow)
        c.rect(16 - half_w + 1, y, max(1, half_w - 1), 1, tunic_mid)
    c.rect(10, 15 + bob, 12, 5, tunic_dark)
    c.rect(12, 16 + bob, 8, 5, tunic_mid)

    # Exposed forearms and storm-charged wrist wraps.
    c.rect(7, 16 + bob, 4, 4, skin)
    c.rect(21, 16 + bob, 4, 4, skin)
    c.rect(7, 18 + bob, 4, 2, arc_cyan)
    c.rect(21, 18 + bob, 4, 2, arc_cyan)
    c.set(8, 18 + bob, sash_hi)
    c.set(23, 18 + bob, sash_hi)

    # Cross-body sash, tied at the hip, with a cloth tail animated by the run.
    c.line(11, 15 + bob, 20, 20 + bob, sash_gold, 2)
    c.rect(11, 20 + bob, 10, 2, sash_gold)
    c.rect(14, 20 + bob, 4, 2, sash_hi)
    tail_swing = ((frame_idx % 3) - 1) if is_run else 0
    c.line(11, 21 + bob, 6 - abs(tail_swing), 25 + bob + tail_swing, sash_gold, 2)

    # Warm face, cyan brow wrap and tied topknot clearly separate him from Vesper.
    c.rect(12, 8 + bob, 8, 6, skin)
    c.rect(12, 8 + bob, 8, 2, hair)
    c.rect(12, 9 + bob, 8, 1, arc_cyan)
    c.rect(13, 11 + bob, 2, 1, hair)
    c.rect(18, 11 + bob, 2, 1, hair)
    c.rect(15, 4 + bob, 4, 4, hair)
    c.rect(16, 3 + bob, 3, 2, arc_cyan)
    c.rect(17, 1 + bob, 2, 2, hair)
    c.set(17, 2 + bob, sash_hi)

    # Faint wind cuts trail the quick dash animation.
    if is_run and frame_idx in (0, 2):
        c.line(4, 13 + bob, 7, 15 + bob, arc_cyan, 1)
        c.line(3, 17 + bob, 6, 18 + bob, arc_cyan, 1)

    c.add_outline(outline)
    return c


def make_player_thane(frame_idx: int, is_run: bool) -> PixelCanvas:
    """Thane — Ashen Juggernaut: a broad, horned furnace knight."""
    c = PixelCanvas(32, 32)
    outline = (18, 12, 15, 255)
    armor_shadow = (33, 30, 38, 255)
    plate_dark = (54, 50, 60, 255)
    plate_mid = (88, 82, 96, 255)
    plate_rim = (158, 148, 164, 255)
    ash = (111, 84, 76, 255)
    ember = (255, 99, 33, 255)
    ember_hot = (255, 215, 110, 255)
    cape = (82, 25, 31, 255)

    stomp = (1 if frame_idx == 1 else 0) if not is_run else (1 if frame_idx in (1, 3) else 0)

    if not is_run:
        c.rect(9, 24, 6, 6, armor_shadow)
        c.rect(17, 24, 6, 6, armor_shadow)
        c.rect(10, 27, 4, 2, plate_rim)
        c.rect(18, 27, 4, 2, plate_rim)
    else:
        ly = 23 if frame_idx in (0, 1) else 25
        ry = 25 if frame_idx in (0, 1) else 23
        c.rect(9, ly, 6, 6, armor_shadow)
        c.rect(17, ry, 6, 6, armor_shadow)

    # Torn mantle and wide torso sell the heavyweight silhouette.
    c.rect(7, 13 + stomp, 18, 12, cape)
    c.set(8, 24 + stomp, ember)
    c.set(23, 23 + stomp, ember)
    c.rect(9, 13 + stomp, 14, 12, armor_shadow)
    c.rect(11, 14 + stomp, 10, 9, plate_dark)
    c.rect(12, 15 + stomp, 8, 7, plate_mid)
    c.rect(13, 15 + stomp, 2, 7, plate_rim)
    c.rect(17, 16 + stomp, 3, 6, armor_shadow)

    # Furnace core and branching molten cracks.
    c.rect(15, 16 + stomp, 4, 5, ember)
    c.rect(16, 17 + stomp, 2, 3, ember_hot)
    c.line(15, 18 + stomp, 12, 21 + stomp, ember, 1)
    c.line(18, 20 + stomp, 20, 22 + stomp, ember, 1)

    # Layered iron pauldrons, rivets and outward-facing spikes.
    c.rect(5, 11 + stomp, 7, 6, plate_dark)
    c.rect(6, 11 + stomp, 5, 4, plate_mid)
    c.rect(6, 11 + stomp, 5, 1, plate_rim)
    c.line(7, 12 + stomp, 4, 8 + stomp, plate_rim, 2)
    c.set(8, 15 + stomp, ember)
    c.rect(20, 11 + stomp, 7, 6, plate_dark)
    c.rect(21, 11 + stomp, 5, 4, plate_mid)
    c.rect(21, 11 + stomp, 5, 1, plate_rim)
    c.line(24, 12 + stomp, 27, 8 + stomp, plate_rim, 2)
    c.set(23, 15 + stomp, ember)

    # Right gauntlet sits beside the grip point, behind the greatsword.
    c.rect(22, 16 + stomp, 5, 5, armor_shadow)
    c.rect(23, 17 + stomp, 4, 3, plate_mid)
    c.rect(24, 18 + stomp, 3, 2, plate_rim)
    c.set(25, 18 + stomp, ember_hot)

    # Heavy helm, twin broken horns, and a glowing slit visor.
    c.rect(10, 5 + stomp, 12, 9, plate_dark)
    c.rect(12, 5 + stomp, 8, 2, plate_rim)
    c.rect(12, 7 + stomp, 8, 5, plate_mid)
    c.line(11, 7 + stomp, 7, 3 + stomp, plate_rim, 2)
    c.line(20, 7 + stomp, 24, 3 + stomp, plate_rim, 2)
    c.rect(13, 9 + stomp, 6, 2, ember)
    c.rect(14, 9 + stomp, 4, 1, ember_hot)
    c.set(11, 12 + stomp, ash)
    c.set(20, 12 + stomp, ash)

    c.add_outline(outline)
    return c


def make_player_mirella(frame_idx: int, is_run: bool) -> PixelCanvas:
    """Mirella — Hex Matriarch: a crowned witch with a raised lantern-scepter arm."""
    c = PixelCanvas(32, 32)
    outline = (18, 10, 27, 255)
    robe_shadow = (29, 17, 49, 255)
    robe_dark = (49, 28, 75, 255)
    robe_mid = (91, 48, 128, 255)
    trim_violet = (193, 122, 255, 255)
    soul_pink = (248, 117, 213, 255)
    moonlight = (224, 197, 255, 255)
    skin = (177, 133, 173, 255)

    hover = (1 if frame_idx == 1 else 0) if not is_run else (-1 if frame_idx in (1, 3) else 0)
    sway = ((frame_idx % 3) - 1) if is_run else 0

    # Floating gown with a split luminous front panel.
    for y in range(13 + hover, 28 + hover):
        t = (y - (13 + hover)) / 15.0
        half_w = int(3.5 + t * 5.5)
        cx = 16 + int(sway * t)
        c.rect(cx - half_w, y, half_w * 2, 1, robe_shadow)
        c.set(cx - half_w, y, trim_violet)
        c.set(cx + half_w - 1, y, trim_violet)
        if t > 0.2:
            c.rect(cx - half_w + 2, y, max(1, (half_w - 2) * 2), 1, robe_mid)
    c.rect(14 + sway, 17 + hover, 4, 8, robe_dark)
    c.line(16 + sway, 18 + hover, 16 + sway, 24 + hover, moonlight, 1)
    c.set(15 + sway, 24 + hover, soul_pink)
    c.set(17 + sway, 24 + hover, soul_pink)

    # Long side locks and a dark bodice with an amethyst seal.
    c.rect(9, 9 + hover, 4, 10, robe_dark)
    c.rect(19, 9 + hover, 4, 10, robe_dark)
    c.rect(12, 12 + hover, 8, 8, robe_dark)
    c.rect(11, 13 + hover, 10, 2, trim_violet)
    c.rect(15, 15 + hover, 2, 3, soul_pink)
    c.set(15, 15 + hover, moonlight)

    # Raised sleeve and pale hand visibly meet the lantern-scepter grip.
    c.line(18, 15 + hover, 22, 17 + hover, robe_dark, 3)
    c.rect(21, 16 + hover, 4, 3, trim_violet)
    c.rect(23, 17 + hover, 3, 3, skin)
    c.set(24, 18 + hover, moonlight)

    # Pale face, sharp eyes and an asymmetric crescent crown.
    c.rect(12, 8 + hover, 8, 5, skin)
    c.rect(12, 8 + hover, 8, 2, robe_shadow)
    c.rect(13, 10 + hover, 2, 1, soul_pink)
    c.rect(18, 10 + hover, 2, 1, soul_pink)
    c.rect(7, 7 + hover, 18, 2, robe_shadow)
    c.rect(9, 7 + hover, 14, 1, trim_violet)
    c.rect(10, 5 + hover, 11, 2, robe_mid)
    c.rect(12, 3 + hover, 8, 2, robe_shadow)
    c.line(15, 4 + hover, 20, 1 + hover, moonlight, 2)
    c.set(9, 8 + hover, soul_pink)

    c.add_outline(outline)
    return c


def scale_nearest(source: PixelCanvas, scale: int) -> PixelCanvas:
    """Scale pixel art without blurring so portraits stay crisp in the class menu."""
    if scale < 1:
        raise ValueError("scale must be a positive integer")
    scaled = PixelCanvas(source.width * scale, source.height * scale)
    for y in range(source.height):
        for x in range(source.width):
            color = source.get(x, y)
            if color[3] == 0:
                continue
            for dy in range(scale):
                for dx in range(scale):
                    scaled.set(x * scale + dx, y * scale + dy, color)
    return scaled


def make_weapons_and_flash() -> Dict[str, PixelCanvas]:
    """2. 4 Signature Weapons + Muzzle Flash"""
    outline = (10, 12, 18, 255)
    out: Dict[str, PixelCanvas] = {}

    # 2a. Repeater Crossbow (Vesper) — 26x16 px, pivot [0.22, 0.5]
    xbow = PixelCanvas(26, 16)
    wood = (112, 64, 44, 255)
    steel_dark = (56, 68, 90, 255)
    steel_light = (158, 178, 210, 255)
    cyan_glow = (94, 242, 255, 255)
    xbow.rect(3, 8, 4, 4, wood)
    xbow.rect(5, 7, 16, 2, steel_dark)
    xbow.rect(6, 7, 14, 1, steel_light)
    # Curved bow prod near front (x=17..20)
    xbow.line(19, 2, 16, 7, steel_light, 2)
    xbow.line(19, 13, 16, 8, steel_light, 2)
    # Glowing string & loaded bolt tip
    xbow.line(19, 2, 12, 7, cyan_glow, 1)
    xbow.line(19, 13, 12, 8, cyan_glow, 1)
    xbow.rect(21, 7, 3, 2, cyan_glow)
    xbow.add_outline(outline)
    out["weapon_crossbow"] = xbow
    out["weapon_gun"] = xbow

    # 2b. Twin-Crescent Glaive (Kaelen) — 30x14 px, pivot [0.35, 0.5]
    glaive = PixelCanvas(30, 14)
    shaft = (42, 52, 68, 255)
    gold_wrap = (234, 179, 8, 255)
    blade_mid = (56, 189, 248, 255)
    blade_edge = (224, 252, 255, 255)
    glaive.rect(5, 6, 20, 2, shaft)
    glaive.rect(10, 6, 3, 2, gold_wrap)
    glaive.rect(17, 6, 3, 2, gold_wrap)
    # Forward crescent blade
    glaive.line(21, 3, 27, 6, blade_mid, 2)
    glaive.line(21, 10, 27, 7, blade_mid, 2)
    glaive.line(23, 2, 28, 6, blade_edge, 1)
    glaive.line(23, 11, 28, 7, blade_edge, 1)
    # Rear crescent blade
    glaive.line(7, 4, 2, 6, blade_mid, 2)
    glaive.line(7, 9, 2, 7, blade_mid, 2)
    glaive.set(1, 6, blade_edge)
    glaive.add_outline(outline)
    out["weapon_glaive"] = glaive

    # 2c. Executioner Greatsword (Thane) — 34x16 px, pivot [0.20, 0.5]
    sword = PixelCanvas(34, 16)
    grip = (92, 48, 36, 255)
    guard = (156, 144, 164, 255)
    blade_dark = (68, 74, 88, 255)
    blade_hi = (176, 188, 208, 255)
    ember_core = (255, 128, 38, 255)
    sword.rect(2, 7, 5, 2, grip)
    sword.rect(7, 3, 2, 10, guard)
    # Broad heavy blade
    sword.rect(9, 5, 20, 6, blade_dark)
    sword.rect(9, 5, 20, 1, blade_hi)
    sword.rect(9, 10, 20, 1, blade_hi)
    sword.rect(10, 7, 17, 2, ember_core)
    # Cleaver/executioner tip
    sword.rect(29, 6, 3, 4, blade_hi)
    sword.rect(32, 7, 1, 2, blade_hi)
    sword.add_outline(outline)
    out["weapon_greatsword"] = sword

    # 2d. Grim Lantern Scepter (Mirella) — 26x16 px, pivot [0.22, 0.5]
    scepter = PixelCanvas(26, 16)
    staff_wood = (74, 46, 86, 255)
    iron_cage = (148, 136, 174, 255)
    hex_violet = (216, 114, 255, 255)
    hex_core = (255, 232, 255, 255)
    scepter.rect(3, 7, 16, 2, staff_wood)
    scepter.rect(17, 5, 2, 6, iron_cage)
    # Lantern head & glowing soul flame
    scepter.rect(19, 4, 5, 8, iron_cage)
    scepter.rect(20, 5, 3, 6, hex_violet)
    scepter.rect(21, 6, 1, 4, hex_core)
    scepter.add_outline(outline)
    out["weapon_scepter"] = scepter

    # Muzzle flash (white/grayscale for class tinting)
    for idx in range(2):
        f = PixelCanvas(24, 16)
        core = (255, 255, 255, 255)
        outer = (225, 235, 255, 230)
        length = 14 if idx == 0 else 10
        spread = 5 if idx == 0 else 3
        f.line(2, 8, 2 + length, 8, outer, 3)
        f.line(2, 8, 2 + length - 3, 8, core, 1)
        f.line(3, 8, 3 + length // 2, 8 - spread, outer, 1)
        f.line(3, 8, 3 + length // 2, 8 + spread, outer, 1)
        out[f"muzzle_flash_{idx}"] = f

    return out


def make_melee_slash() -> Dict[str, PixelCanvas]:
    """2e. Crescent Melee Slash Arc VFX — 48x48 px (3 frames, White/Grayscale)"""
    out: Dict[str, PixelCanvas] = {}
    for idx in range(3):
        c = PixelCanvas(48, 48)
        fade = 1.0 - idx * 0.25
        outer_r = 21.0 + idx * 1.0
        inner_r = 12.0 + idx * 3.5
        for y in range(48):
            for x in range(48):
                dx = (x + 0.5) - 18.0
                dy = (y + 0.5) - 24.0
                d = math.hypot(dx, dy)
                ang = math.atan2(dy, dx)
                if inner_r <= d <= outer_r and abs(ang) <= 1.15:
                    ang_falloff = math.cos((ang / 1.15) * (math.pi * 0.5))
                    rad_t = (d - inner_r) / max(0.5, outer_r - inner_r)
                    edge_boost = rad_t ** 1.3
                    a = int(255 * fade * ang_falloff * (0.35 + 0.65 * edge_boost))
                    if a > 8:
                        lum = int(195 + 60 * edge_boost)
                        c.set(x, y, (lum, lum, 255, min(255, a)))
        out[f"vfx_slash_{idx}"] = c
    return out


def make_bullets() -> Dict[str, PixelCanvas]:
    """3 & 4. Peluru Utama (16x16, 2 frame) & Splinter (12x12, 1 frame) — White/Grayscale for Shader Tinting"""
    b0 = PixelCanvas(16, 16)
    b0.ellipse(8.5, 8.0, 6.0, 3.2, (180, 195, 215, 210))
    b0.ellipse(9.5, 8.0, 4.2, 2.0, (255, 255, 255, 255))

    b1 = PixelCanvas(16, 16)
    b1.ellipse(8.5, 8.0, 6.8, 3.8, (205, 220, 240, 230))
    b1.ellipse(9.5, 8.0, 4.8, 2.3, (255, 255, 255, 255))

    sp = PixelCanvas(12, 12)
    sp.line(2, 6, 10, 6, (200, 215, 235, 230), 3)
    sp.line(3, 6, 9, 6, (255, 255, 255, 255), 1)
    sp.set(10, 6, (255, 255, 255, 255))

    return {"bullet_main_0": b0, "bullet_main_1": b1, "bullet_splinter_0": sp}


def make_swarmer(frame_idx: int) -> PixelCanvas:
    """5. Musuh Tipe 1: Swarmer (Shadow Ghoul) — 24x24 px (4 Walk)"""
    c = PixelCanvas(24, 24)
    outline = (14, 10, 22, 255)
    body_dark = (64, 42, 98, 255)
    body_rim = (152, 98, 218, 255)
    eye = (255, 58, 124, 255)

    bob = 1 if frame_idx in (1, 3) else 0
    c.ellipse(12, 13 + bob, 6.5, 5.5, body_dark)
    c.ellipse(11, 11 + bob, 4.5, 3.0, body_rim)
    # Jagged dorsal spikes
    c.line(9, 7 + bob, 8, 4 + bob, body_rim, 1)
    c.line(13, 7 + bob, 14, 4 + bob, body_rim, 1)
    # Glowing eyes
    c.rect(9, 12 + bob, 2, 2, eye)
    c.rect(14, 12 + bob, 2, 2, eye)
    # Scuttling claws
    leg_shift = [-2, 0, 2, 0][frame_idx % 4]
    c.line(8, 17 + bob, 6 + leg_shift, 21, body_rim, 1)
    c.line(12, 17 + bob, 12 - leg_shift, 21, body_dark, 2)
    c.line(16, 17 + bob, 18 + leg_shift, 21, body_rim, 1)

    c.add_outline(outline)
    return c


def make_rusher(frame_idx: int) -> PixelCanvas:
    """6. Musuh Tipe 2: Rusher (Crimson Hound) — 24x24 px (4 Walk)"""
    c = PixelCanvas(24, 24)
    outline = (18, 8, 14, 255)
    fur_dark = (114, 30, 48, 255)
    fur_bright = (218, 66, 92, 255)
    eye = (255, 182, 28, 255)

    stretch = 1 if frame_idx in (0, 2) else -1
    c.ellipse(12, 13, 7.5 + stretch * 0.5, 4.0, fur_dark)
    c.ellipse(11, 11, 5.5, 2.2, fur_bright)
    # Horn / crest
    c.line(14, 10, 19, 7, fur_bright, 1)
    c.line(6, 12, 3, 9 - (frame_idx % 2), fur_bright, 1)  # tail
    # Eye
    c.rect(15, 12, 2, 2, eye)
    # Bounding legs
    f_leg = [3, 0, -3, 0][frame_idx % 4]
    c.line(15, 15, 17 + f_leg, 20, fur_bright, 1)
    c.line(8, 15, 6 - f_leg, 20, fur_bright, 1)

    c.add_outline(outline)
    return c


def make_brute(frame_idx: int) -> PixelCanvas:
    """7. Musuh Tipe 3: Brute / Tank (Armored Golem) — 32x32 px (4 Walk)"""
    c = PixelCanvas(32, 32)
    outline = (12, 15, 22, 255)
    armor_dark = (58, 70, 92, 255)
    armor_mid = (104, 122, 154, 255)
    armor_rim = (178, 198, 232, 255)
    core = (255, 108, 32, 255)

    stomp = 1 if frame_idx in (1, 3) else 0
    # Heavy torso
    c.rect(7, 7 + stomp, 18, 16, armor_dark)
    c.rect(9, 8 + stomp, 14, 12, armor_mid)
    # Massive shoulder pauldrons
    c.rect(4, 8 + stomp, 5, 7, armor_mid)
    c.rect(4, 8 + stomp, 5, 2, armor_rim)
    c.rect(23, 8 + stomp, 5, 7, armor_mid)
    c.rect(23, 8 + stomp, 5, 2, armor_rim)
    # Head & furnace core
    c.rect(12, 4 + stomp, 8, 4, armor_rim)
    c.rect(14, 6 + stomp, 4, 1, core)
    c.circle(16, 15 + stomp, 2.5, core)
    # Stomping pillars
    l_y = 23 if frame_idx == 0 else 24
    r_y = 23 if frame_idx == 2 else 24
    c.rect(8, l_y, 5, 6, armor_dark)
    c.rect(19, r_y, 5, 6, armor_dark)

    c.add_outline(outline)
    return c


def make_boss_warden(frame_idx: int, is_charge: bool) -> PixelCanvas:
    """8. Mini-Boss (Abyssal Warden) — 64x64 px (4 Walk, 2 Charge)"""
    c = PixelCanvas(64, 64)
    outline = (10, 8, 18, 255)
    robe_dark = (46, 36, 74, 255)
    robe_mid = (86, 68, 134, 255)
    horn_rim = (192, 132, 252, 255) if not is_charge else (255, 56, 108, 255)
    core_glow = (168, 85, 247, 255) if not is_charge else (255, 30, 86, 255)
    core_hot = (255, 255, 255, 255)

    bob = (frame_idx % 2) * 2 if not is_charge else -2
    flare = (frame_idx % 3) * 2

    # Flowing tattered mantle
    for y in range(22 + bob, 58):
        t = (y - (22 + bob)) / 36.0
        hw = int(11 + t * (12 + flare))
        c.rect(32 - hw, y, hw * 2, 1, robe_dark)
        c.set(32 - hw, y, horn_rim)
        c.set(32 + hw - 1, y, horn_rim)
        if t < 0.7:
            c.rect(32 - hw + 3, y, max(1, (hw - 3) * 2), 1, robe_mid)

    # Armored shoulders
    c.ellipse(17, 26 + bob, 7, 5, robe_mid)
    c.ellipse(47, 26 + bob, 7, 5, robe_mid)

    # Hooded skull helm & twin curved horns
    c.ellipse(32, 17 + bob, 8, 7, robe_dark)
    c.line(25, 14 + bob, 16, 6 + bob, horn_rim, 3)
    c.line(16, 6 + bob, 19, 2 + bob, horn_rim, 2)
    c.line(39, 14 + bob, 48, 6 + bob, horn_rim, 3)
    c.line(48, 6 + bob, 45, 2 + bob, horn_rim, 2)

    # Eyes & chest spectral lantern core
    c.rect(27, 17 + bob, 3, 2, core_hot)
    c.rect(34, 17 + bob, 3, 2, core_hot)

    pulse_r = 5.5 if not is_charge else (7.5 + frame_idx * 1.5)
    c.circle(32, 33 + bob, pulse_r, core_glow)
    c.circle(32, 33 + bob, pulse_r * 0.45, core_hot)

    if is_charge:
        # Telegraph energy rings around hands
        c.circle(14, 32 + bob, 4 + frame_idx, core_glow)
        c.circle(50, 32 + bob, 4 + frame_idx, core_glow)

    c.add_outline(outline)
    return c


def make_xp_gems() -> Dict[str, PixelCanvas]:
    """9. Kristal XP Kecil (12x12, 2 frame) & Besar (16x16, 2 frame)"""
    out: Dict[str, PixelCanvas] = {}
    for idx in range(2):
        s = PixelCanvas(12, 12)
        c_outer = (16, 185, 129, 255)
        c_inner = (110, 231, 183, 255)
        for dy in range(-4, 5):
            hw = 4 - abs(dy)
            s.rect(6 - hw, 6 + dy, hw * 2 + 1, 1, c_outer)
        for dy in range(-2, 3):
            hw = 2 - abs(dy)
            s.rect(6 - hw, 6 + dy, hw * 2 + 1, 1, c_inner)
        s.set(5 + idx, 4 + idx, (255, 255, 255, 255))
        s.add_outline((8, 28, 24, 255))
        out[f"xp_gem_small_{idx}"] = s

    for idx in range(2):
        lg = PixelCanvas(16, 16)
        c_outer = (245, 158, 11, 255)
        c_inner = (253, 224, 71, 255)
        for dy in range(-6, 7):
            hw = 6 - abs(dy)
            lg.rect(8 - hw, 8 + dy, hw * 2 + 1, 1, c_outer)
        for dy in range(-3, 4):
            hw = 3 - abs(dy)
            lg.rect(8 - hw, 8 + dy, hw * 2 + 1, 1, c_inner)
        lg.rect(6 + idx * 2, 5 + idx, 2, 2, (255, 255, 255, 255))
        lg.add_outline((38, 22, 6, 255))
        out[f"xp_gem_large_{idx}"] = lg

    return out


def make_shockwave() -> Dict[str, PixelCanvas]:
    """10. Cincin Ledakan (Shockwave) — 64x64 px (5 frames, White/Grayscale)"""
    out: Dict[str, PixelCanvas] = {}
    for idx in range(5):
        c = PixelCanvas(64, 64)
        t = idx / 4.0
        outer_r = 8.0 + t * 22.0
        thickness = max(1.5, 5.0 * (1.0 - t * 0.65))
        inner_r = max(0.0, outer_r - thickness)
        alpha = int(255 * (1.0 - t * 0.72))
        for y in range(64):
            for x in range(64):
                dx = (x + 0.5) - 32.0
                dy = (y + 0.5) - 32.0
                d = math.hypot(dx, dy)
                if inner_r <= d <= outer_r:
                    edge = 1.0 - abs(d - (inner_r + outer_r) * 0.5) / max(0.5, thickness * 0.5)
                    lum = int(200 + 55 * max(0.0, edge))
                    c.set(x, y, (lum, lum, 255, alpha))
        out[f"vfx_shockwave_{idx}"] = c
    return out


def make_lightning() -> Dict[str, PixelCanvas]:
    """11. Sambaran Petir (Lightning Arc) — 16x64 px (3 frames)"""
    out: Dict[str, PixelCanvas] = {}
    rng = random.Random(2026)
    for idx in range(3):
        c = PixelCanvas(16, 64)
        pts = [(8, 0)]
        y = 0
        while y < 60:
            y = min(63, y + rng.randint(6, 10))
            x = max(3, min(12, pts[-1][0] + rng.randint(-4, 4)))
            pts.append((x, y))
        for i in range(len(pts) - 1):
            c.line(pts[i][0], pts[i][1], pts[i + 1][0], pts[i + 1][1], (147, 217, 255, 220), 3)
            c.line(pts[i][0], pts[i][1], pts[i + 1][0], pts[i + 1][1], (255, 255, 255, 255), 1)
        out[f"vfx_lightning_{idx}"] = c
    return out


def make_status_icons() -> Dict[str, PixelCanvas]:
    """12. Ikon Status Burn & Freeze — 12x12 px (2 frames each)"""
    out: Dict[str, PixelCanvas] = {}
    # Burn
    for idx in range(2):
        b = PixelCanvas(12, 12)
        b.ellipse(6, 7, 3.5, 4.0, (234, 88, 12, 255))
        b.ellipse(6, 7.5, 2.0, 2.5, (250, 204, 21, 255))
        tip_x = 5 if idx == 0 else 7
        b.line(6, 4, tip_x, 1, (249, 115, 22, 255), 1)
        b.set(6, 8, (255, 255, 255, 255))
        out[f"icon_burn_{idx}"] = b

    # Freeze
    for idx in range(2):
        f = PixelCanvas(12, 12)
        col = (56, 189, 248, 255) if idx == 0 else (125, 211, 252, 255)
        f.line(6, 1, 6, 10, col, 1)
        f.line(1, 6, 10, 6, col, 1)
        f.line(2, 2, 9, 9, col, 1)
        f.line(9, 2, 2, 9, col, 1)
        f.rect(5, 5, 2, 2, (255, 255, 255, 255))
        out[f"icon_freeze_{idx}"] = f

    return out


def make_drop_shadow() -> PixelCanvas:
    """13. Bayangan Lingkaran (Drop Shadow) — 24x12 px"""
    c = PixelCanvas(24, 12)
    c.ellipse(12.0, 6.0, 10.5, 4.8, (5, 7, 13, 85))
    c.ellipse(12.0, 6.0, 7.0, 3.2, (5, 7, 13, 145))
    return c


def make_floor_tile() -> PixelCanvas:
    """14. Tile Lantai Arena (Seamless Moonlit Gothic Courtyard) — 128x128 px"""
    c = PixelCanvas(128, 128, fill=(46, 56, 78, 255))
    rng = random.Random(42)
    mortar = (22, 27, 40, 255)
    mortar_deep = (15, 19, 29, 255)
    slabs = [
        (46, 56, 78, 255),
        (52, 63, 88, 255),
        (42, 51, 72, 255),
        (56, 68, 94, 255),
    ]
    stone_hi = (78, 93, 126, 255)
    stone_lo = (33, 40, 57, 255)
    speck_hi = (72, 86, 118, 255)
    speck_lo = (35, 43, 61, 255)
    moss = (38, 76, 78, 255)
    rune_inlay = (64, 96, 138, 255)

    # 4x4 ashlar cobblestone grid (32x32 per stone, seamless wrap)
    tile_sz = 32
    for row in range(4):
        y0 = row * tile_sz
        offset_x = (row % 2) * 16
        for col in range(4):
            x0 = (col * tile_sz + offset_x) % 128
            slab_col = slabs[(row * 3 + col * 5) % len(slabs)]
            for dy in range(tile_sz):
                for dx in range(tile_sz):
                    px = (x0 + dx) % 128
                    py = (y0 + dy) % 128
                    if dx == 0 or dy == 0:
                        c.set(px, py, mortar)
                    elif dx == 1 or dy == 1:
                        c.set(px, py, stone_hi)
                    elif dx == tile_sz - 1 or dy == tile_sz - 1:
                        c.set(px, py, stone_lo)
                    else:
                        c.set(px, py, slab_col)

            # Carved subtle gothic corner diamond in alternating flagstones
            if (row + col) % 2 == 0:
                cx = (x0 + 16) % 128
                cy = (y0 + 16) % 128
                for r in range(-5, 6):
                    c.set((cx + r) % 128, (cy - (5 - abs(r))) % 128, rune_inlay)
                    c.set((cx + r) % 128, (cy + (5 - abs(r))) % 128, rune_inlay)

    # Subtle moss tufts along mortar joints
    for _ in range(45):
        mx = rng.randrange(4) * 32 + rng.randint(-2, 2)
        my = rng.randrange(128)
        for oy in range(-1, 2):
            for ox in range(-1, 2):
                if rng.random() > 0.35:
                    c.set((mx + ox) % 128, (my + oy) % 128, moss)

    # Rich weathered stone grain & micro-cracks
    for _ in range(720):
        px = rng.randrange(128)
        py = rng.randrange(128)
        cur = c.get(px, py)
        if cur != mortar and cur != mortar_deep:
            c.set(px, py, speck_hi if rng.random() > 0.52 else speck_lo)

    return c


def make_ground_decals() -> Dict[str, PixelCanvas]:
    """15. Environmental Ground Decals & Player Lantern Glow"""
    out: Dict[str, PixelCanvas] = {}

    # 1. Arcane carved stone sigil (48x48 px)
    rune = PixelCanvas(48, 48)
    ring_outer = (74, 118, 168, 165)
    ring_inner = (102, 168, 224, 195)
    for deg in range(360):
        rad = math.radians(deg)
        for r, col in ((20.0, ring_outer), (13.0, ring_inner)):
            x = int(24 + math.cos(rad) * r)
            y = int(24 + math.sin(rad) * r)
            rune.set(x, y, col)
    # Cardinal rune ticks & inner star
    rune.line(24, 2, 24, 45, ring_outer, 1)
    rune.line(2, 24, 45, 24, ring_outer, 1)
    rune.line(10, 10, 37, 37, ring_inner, 1)
    rune.line(37, 10, 10, 37, ring_inner, 1)
    out["ground_rune_0"] = rune

    # 2. Cracked flagstone & scattered pebbles (32x32 px)
    cracks = PixelCanvas(32, 32)
    crack_dark = (22, 27, 40, 220)
    pebble_hi = (88, 104, 138, 235)
    cracks.line(6, 8, 14, 15, crack_dark, 1)
    cracks.line(14, 15, 24, 13, crack_dark, 1)
    cracks.line(14, 15, 17, 25, crack_dark, 1)
    cracks.rect(9, 20, 2, 2, pebble_hi)
    cracks.rect(22, 8, 3, 2, pebble_hi)
    cracks.rect(25, 22, 2, 2, pebble_hi)
    out["ground_cracks_0"] = cracks

    # 3. Courtyard moss / withered grass cluster (24x24 px)
    tuft = PixelCanvas(24, 24)
    g_dark = (26, 62, 64, 235)
    g_mid = (44, 104, 96, 245)
    g_tip = (82, 156, 136, 255)
    blades = [(12, 18, 7, 9), (12, 18, 11, 6), (12, 18, 15, 8), (12, 18, 18, 12)]
    for x0, y0, x1, y1 in blades:
        tuft.line(x0, y0, x1, y1, g_dark, 2)
        tuft.line(x0, y0 - 1, x1, y1, g_mid, 1)
        tuft.set(x1, y1, g_tip)
    out["ground_tuft_0"] = tuft

    # 4. Soft radial player lantern aura (64x64 px)
    aura = PixelCanvas(64, 64)
    for y in range(64):
        for x in range(64):
            dx = (x + 0.5 - 32.0) / 32.0
            dy = (y + 0.5 - 32.0) / 32.0
            d = math.hypot(dx, dy)
            if d < 1.0:
                falloff = (1.0 - d * d) ** 2.2
                a = int(falloff * 115)
                if a > 0:
                    aura.set(x, y, (130, 188, 255, a))
    out["player_aura_0"] = aura

    return out


# ---------------------------------------------------------------------------
# Normal Map Generation (Tangent-Space Sobel Filter)
# ---------------------------------------------------------------------------

def generate_normal_map(albedo: PixelCanvas, placements: List[Tuple[int, int, int, int]], strength: float = 2.2) -> PixelCanvas:
    # Default flat tangent normal (0, 0, 1) -> RGB (128, 128, 255)
    normal_canvas = PixelCanvas(albedo.width, albedo.height, fill=(128, 128, 255, 255))

    def height_at(x: int, y: int) -> float:
        r, g, b, a = albedo.get(x, y)
        if a == 0:
            return 0.0
        lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255.0
        return 0.35 + 0.65 * lum

    for px, py, pw, ph in placements:
        for y in range(py, py + ph):
            for x in range(px, px + pw):
                _, _, _, a = albedo.get(x, y)
                if a == 0:
                    continue
                tl = height_at(x - 1, y - 1)
                tc = height_at(x, y - 1)
                tr = height_at(x + 1, y - 1)
                ml = height_at(x - 1, y)
                mr = height_at(x + 1, y)
                bl = height_at(x - 1, y + 1)
                bc = height_at(x, y + 1)
                br = height_at(x + 1, y + 1)

                dx = (tr + 2.0 * mr + br) - (tl + 2.0 * ml + bl)
                dy = (bl + 2.0 * bc + br) - (tl + 2.0 * tc + tr)

                nx = -dx * strength
                ny = dy * strength  # +Y up in OpenGL/Three.js tangent space
                nz = 1.0
                inv_len = 1.0 / math.sqrt(nx * nx + ny * ny + nz * nz)
                nx *= inv_len
                ny *= inv_len
                nz *= inv_len

                nr = int((nx * 0.5 + 0.5) * 255)
                ng = int((ny * 0.5 + 0.5) * 255)
                nb = int((nz * 0.5 + 0.5) * 255)
                normal_canvas.set(x, y, (nr, ng, nb, a))

    return normal_canvas


# ---------------------------------------------------------------------------
# Procedural WAV SFX Synthesizer (44.1 kHz, 16-bit Mono)
# ---------------------------------------------------------------------------

def write_wav(filepath: Path, samples: List[float], sample_rate: int = 44100) -> None:
    pcm = bytearray()
    for s in samples:
        clamped = max(-1.0, min(1.0, s))
        pcm.extend(struct.pack("<h", int(clamped * 32767)))
    with wave.open(str(filepath), "wb") as wf:
        wf.setnchannels(1)
        wf.setsampwidth(2)
        wf.setframerate(sample_rate)
        wf.writeframes(bytes(pcm))


def generate_sfx_pack(sfx_dir: Path) -> List[str]:
    sr = 44100
    rng = random.Random(99)
    created: List[str] = []

    # 1. shoot.wav — Punchy pitch-drop pulse + crisp noise transient
    dur = 0.14
    n = int(sr * dur)
    shoot_samples = []
    phase = 0.0
    for i in range(n):
        t = i / sr
        env = math.exp(-t * 28.0)
        freq = 520.0 * math.exp(-t * 18.0) + 95.0
        phase += 2.0 * math.pi * freq / sr
        tone = math.sin(phase)
        noise = (rng.random() * 2.0 - 1.0) * math.exp(-t * 60.0) * 0.55
        shoot_samples.append((tone * 0.7 + noise) * env * 0.75)
    write_wav(sfx_dir / "shoot.wav", shoot_samples, sr)
    created.append("shoot.wav")

    # 2. reload.wav — Mechanical double-click latch
    dur = 0.24
    n = int(sr * dur)
    reload_samples = []
    for i in range(n):
        t = i / sr
        click1 = math.exp(-((t - 0.02) ** 2) / 0.00004) * math.sin(2 * math.pi * 1450 * t)
        click2 = math.exp(-((t - 0.15) ** 2) / 0.00005) * math.sin(2 * math.pi * 1950 * t)
        noise = (rng.random() * 2.0 - 1.0) * (
            math.exp(-((t - 0.02) ** 2) / 0.00003) + math.exp(-((t - 0.15) ** 2) / 0.00004)
        ) * 0.4
        reload_samples.append((click1 * 0.65 + click2 * 0.8 + noise) * 0.7)
    write_wav(sfx_dir / "reload.wav", reload_samples, sr)
    created.append("reload.wav")

    # 3. hit.wav — Short fleshy/impact thud
    dur = 0.09
    n = int(sr * dur)
    hit_samples = []
    for i in range(n):
        t = i / sr
        env = math.exp(-t * 42.0)
        val = math.sin(2 * math.pi * 180 * t) * 0.6 + (rng.random() * 2.0 - 1.0) * 0.5
        hit_samples.append(val * env * 0.65)
    write_wav(sfx_dir / "hit.wav", hit_samples, sr)
    created.append("hit.wav")

    # 4. lightning.wav — High-voltage electric crackle + snap
    dur = 0.22
    n = int(sr * dur)
    bolt_samples = []
    for i in range(n):
        t = i / sr
        env = math.exp(-t * 16.0)
        crackle = 1.0 if rng.random() > 0.72 else 0.15
        raw = (rng.random() * 2.0 - 1.0) * crackle
        zap = math.sin(2 * math.pi * (2400 - t * 6500) * t) * 0.35
        bolt_samples.append((raw * 0.75 + zap) * env * 0.75)
    write_wav(sfx_dir / "lightning.wav", bolt_samples, sr)
    created.append("lightning.wav")

    # 5. explosion.wav — Sub-bass boom + filtered rumble
    dur = 0.42
    n = int(sr * dur)
    exp_samples = []
    lp = 0.0
    phase = 0.0
    for i in range(n):
        t = i / sr
        env = math.exp(-t * 8.5)
        freq = 110.0 * math.exp(-t * 6.0) + 32.0
        phase += 2.0 * math.pi * freq / sr
        sub = math.sin(phase) * 0.65
        white = rng.random() * 2.0 - 1.0
        lp = lp + 0.18 * (white - lp)
        exp_samples.append((sub + lp * 0.85) * env * 0.85)
    write_wav(sfx_dir / "explosion.wav", exp_samples, sr)
    created.append("explosion.wav")

    # 6. xp_pickup.wav — Bright crystalline chime
    dur = 0.16
    n = int(sr * dur)
    xp_samples = []
    for i in range(n):
        t = i / sr
        env = math.exp(-t * 22.0)
        f1 = 1046.5  # C6
        f2 = 1567.98  # G6
        freq = f1 if t < 0.055 else f2
        val = math.sin(2 * math.pi * freq * t) + 0.35 * math.sin(2 * math.pi * freq * 2.0 * t)
        xp_samples.append(val * env * 0.45)
    write_wav(sfx_dir / "xp_pickup.wav", xp_samples, sr)
    created.append("xp_pickup.wav")

    # 7. slash.wav — Crisp melee blade/air whoosh
    dur = 0.15
    n = int(sr * dur)
    slash_samples = []
    bp = 0.0
    for i in range(n):
        t = i / sr
        env = math.sin(min(1.0, t / 0.03) * math.pi * 0.5) * math.exp(-t * 24.0)
        white = rng.random() * 2.0 - 1.0
        bp = bp + 0.32 * (white - bp)
        ring = math.sin(2 * math.pi * (820.0 - t * 2400.0) * t) * 0.28
        slash_samples.append((bp * 0.85 + ring) * env * 0.72)
    write_wav(sfx_dir / "slash.wav", slash_samples, sr)
    created.append("slash.wav")

    # 8. skill.wav — Dramatic arcane/kinetic active skill burst
    dur = 0.32
    n = int(sr * dur)
    skill_samples = []
    phase = 0.0
    for i in range(n):
        t = i / sr
        env = math.exp(-t * 10.5)
        freq = 260.0 + 440.0 * math.sin(min(1.0, t * 5.0) * math.pi * 0.5)
        phase += 2.0 * math.pi * freq / sr
        tone = math.sin(phase) * 0.55 + math.sin(phase * 1.5) * 0.3
        noise = (rng.random() * 2.0 - 1.0) * math.exp(-t * 18.0) * 0.35
        skill_samples.append((tone + noise) * env * 0.75)
    write_wav(sfx_dir / "skill.wav", skill_samples, sr)
    created.append("skill.wav")

    return created


# ---------------------------------------------------------------------------
# Main Shelf Packer & Exporter
# ---------------------------------------------------------------------------

def main() -> None:
    root = Path(__file__).resolve().parent.parent
    atlas_dir = root / "public" / "atlases"
    portrait_dir = root / "public" / "portraits"
    sfx_dir = root / "public" / "sfx"
    atlas_dir.mkdir(parents=True, exist_ok=True)
    portrait_dir.mkdir(parents=True, exist_ok=True)
    sfx_dir.mkdir(parents=True, exist_ok=True)

    sprites: Dict[str, PixelCanvas] = {}

    # 1. 4 Character Classes (2 Idle, 4 Run each)
    class_makers = {
        "vesper": make_player_vesper,
        "kaelen": make_player_kaelen,
        "thane": make_player_thane,
        "mirella": make_player_mirella,
    }
    for cls_id, maker in class_makers.items():
        for i in range(2):
            sprites[f"player_{cls_id}_idle_{i}"] = maker(i, is_run=False)
        for i in range(4):
            sprites[f"player_{cls_id}_run_{i}"] = maker(i, is_run=True)
        write_png(portrait_dir / f"{cls_id}.png", scale_nearest(maker(0, is_run=False), 4))

    # Default aliases
    for i in range(2):
        sprites[f"player_idle_{i}"] = make_player_vesper(i, is_run=False)
    for i in range(4):
        sprites[f"player_run_{i}"] = make_player_vesper(i, is_run=True)

    # 2. Weapons, Muzzle Flash & Melee Slash VFX
    sprites.update(make_weapons_and_flash())
    sprites.update(make_melee_slash())

    # 3 & 4. Bullets
    sprites.update(make_bullets())

    # 5. Swarmer (4 Walk)
    for i in range(4):
        sprites[f"enemy_swarmer_{i}"] = make_swarmer(i)

    # 6. Rusher (4 Walk)
    for i in range(4):
        sprites[f"enemy_rusher_{i}"] = make_rusher(i)

    # 7. Brute (4 Walk)
    for i in range(4):
        sprites[f"enemy_brute_{i}"] = make_brute(i)

    # 8. Mini-Boss Warden (4 Walk, 2 Charge)
    for i in range(4):
        sprites[f"boss_warden_walk_{i}"] = make_boss_warden(i, is_charge=False)
    for i in range(2):
        sprites[f"boss_warden_charge_{i}"] = make_boss_warden(i, is_charge=True)

    # 9. XP Gems
    sprites.update(make_xp_gems())

    # 10. Shockwave VFX
    sprites.update(make_shockwave())

    # 11. Lightning Arc VFX
    sprites.update(make_lightning())

    # 12. Status Icons
    sprites.update(make_status_icons())

    # 13. Drop Shadow
    sprites["drop_shadow_0"] = make_drop_shadow()

    # 14. Seamless Floor Tile & Ground Decals
    sprites["floor_tile_0"] = make_floor_tile()
    sprites.update(make_ground_decals())

    # Shelf-pack into 1024x1024 with 2px padding
    atlas_size = 1024
    padding = 2
    albedo = PixelCanvas(atlas_size, atlas_size, fill=TRANSPARENT)

    # Sort tallest first for clean shelf packing
    ordered_items = sorted(sprites.items(), key=lambda kv: (-kv[1].height, -kv[1].width, kv[0]))

    cursor_x = padding
    cursor_y = padding
    row_h = 0
    placements: List[Tuple[int, int, int, int]] = []
    frames_meta: Dict[str, dict] = {}

    weapon_pivots = {
        "weapon_gun": [0.25, 0.5],
        "weapon_crossbow": [0.22, 0.5],
        "weapon_glaive": [0.35, 0.5],
        "weapon_greatsword": [0.20, 0.5],
        "weapon_scepter": [0.22, 0.5],
    }

    for name, spr in ordered_items:
        if cursor_x + spr.width + padding > atlas_size:
            cursor_x = padding
            cursor_y += row_h + padding
            row_h = 0
        if cursor_y + spr.height + padding > atlas_size:
            raise RuntimeError(f"Atlas overflow when packing {name}")

        albedo.blit(spr, cursor_x, cursor_y)
        placements.append((cursor_x, cursor_y, spr.width, spr.height))

        # Three.js default TextureLoader flipY = true UV mapping
        u = cursor_x / atlas_size
        u_scale = spr.width / atlas_size
        v = 1.0 - (cursor_y + spr.height) / atlas_size
        v_scale = spr.height / atlas_size

        pivot = weapon_pivots.get(name, [0.5, 0.5])
        frames_meta[name] = {
            "frame": {"x": cursor_x, "y": cursor_y, "w": spr.width, "h": spr.height},
            "uvRect": [round(u, 6), round(v, 6), round(u_scale, 6), round(v_scale, 6)],
            "pivot": pivot,
        }

        cursor_x += spr.width + padding
        row_h = max(row_h, spr.height)

    animations_meta = {
        "player_idle": ["player_idle_0", "player_idle_1"],
        "player_run": ["player_run_0", "player_run_1", "player_run_2", "player_run_3"],
        "player_vesper_idle": ["player_vesper_idle_0", "player_vesper_idle_1"],
        "player_vesper_run": [f"player_vesper_run_{i}" for i in range(4)],
        "player_kaelen_idle": ["player_kaelen_idle_0", "player_kaelen_idle_1"],
        "player_kaelen_run": [f"player_kaelen_run_{i}" for i in range(4)],
        "player_thane_idle": ["player_thane_idle_0", "player_thane_idle_1"],
        "player_thane_run": [f"player_thane_run_{i}" for i in range(4)],
        "player_mirella_idle": ["player_mirella_idle_0", "player_mirella_idle_1"],
        "player_mirella_run": [f"player_mirella_run_{i}" for i in range(4)],
        "muzzle_flash": ["muzzle_flash_0", "muzzle_flash_1"],
        "vfx_slash": ["vfx_slash_0", "vfx_slash_1", "vfx_slash_2"],
        "bullet_main": ["bullet_main_0", "bullet_main_1"],
        "enemy_swarmer": ["enemy_swarmer_0", "enemy_swarmer_1", "enemy_swarmer_2", "enemy_swarmer_3"],
        "enemy_rusher": ["enemy_rusher_0", "enemy_rusher_1", "enemy_rusher_2", "enemy_rusher_3"],
        "enemy_brute": ["enemy_brute_0", "enemy_brute_1", "enemy_brute_2", "enemy_brute_3"],
        "boss_warden_walk": [
            "boss_warden_walk_0",
            "boss_warden_walk_1",
            "boss_warden_walk_2",
            "boss_warden_walk_3",
        ],
        "boss_warden_charge": ["boss_warden_charge_0", "boss_warden_charge_1"],
        "xp_gem_small": ["xp_gem_small_0", "xp_gem_small_1"],
        "xp_gem_large": ["xp_gem_large_0", "xp_gem_large_1"],
        "vfx_shockwave": [f"vfx_shockwave_{i}" for i in range(5)],
        "vfx_lightning": [f"vfx_lightning_{i}" for i in range(3)],
        "icon_burn": ["icon_burn_0", "icon_burn_1"],
        "icon_freeze": ["icon_freeze_0", "icon_freeze_1"],
    }

    atlas_json = {
        "meta": {
            "app": "DawnSurvivorAssetPipeline",
            "image": "entities_albedo.png",
            "normalMap": "entities_normal.png",
            "size": {"w": atlas_size, "h": atlas_size},
            "padding": padding,
            "uvConvention": "threejs_flipY_true",
        },
        "frames": frames_meta,
        "animations": animations_meta,
    }

    normal_map = generate_normal_map(albedo, placements)

    write_png(atlas_dir / "entities_albedo.png", albedo)
    write_png(atlas_dir / "entities_normal.png", normal_map)
    (atlas_dir / "entities.json").write_text(json.dumps(atlas_json, indent=2), encoding="utf-8")

    sfx_files = generate_sfx_pack(sfx_dir)

    print(f"Generated {len(frames_meta)} sprite frames ({len(animations_meta)} animations) into {atlas_dir}")
    print(f"Used vertical atlas height: {cursor_y + row_h + padding}px / {atlas_size}px")
    print(f"Generated {len(sfx_files)} SFX files into {sfx_dir}: {', '.join(sfx_files)}")


if __name__ == "__main__":
    main()
