/**
 * Generates minimal PNG icons for the Stream Deck plugin manifest.
 * Uses only Node.js built-ins (zlib + fs).
 */
import { deflateSync } from "zlib";
import { writeFileSync, mkdirSync } from "fs";
import { dirname } from "path";

/** Write a minimal RGB PNG file. */
function makePng(width, height, drawFn) {
	// Each scanline: filter byte (0) + width * 3 RGB bytes
	const rows = [];
	for (let y = 0; y < height; y++) {
		const row = Buffer.alloc(1 + width * 3);
		row[0] = 0; // filter None
		for (let x = 0; x < width; x++) {
			const [r, g, b] = drawFn(x, y, width, height);
			row[1 + x * 3] = r;
			row[2 + x * 3] = g;
			row[3 + x * 3] = b;
		}
		rows.push(row);
	}
	const raw = Buffer.concat(rows);
	const compressed = deflateSync(raw);

	function chunk(type, data) {
		const len = Buffer.alloc(4);
		len.writeUInt32BE(data.length);
		const typeBytes = Buffer.from(type, "ascii");
		const crcBuf = Buffer.concat([typeBytes, data]);
		let crc = 0xffffffff;
		for (const byte of crcBuf) {
			crc ^= byte;
			for (let k = 0; k < 8; k++) crc = (crc & 1) ? (0xedb88320 ^ (crc >>> 1)) : (crc >>> 1);
		}
		crc = (crc ^ 0xffffffff) >>> 0;
		const crcBytes = Buffer.alloc(4);
		crcBytes.writeUInt32BE(crc);
		return Buffer.concat([len, typeBytes, data, crcBytes]);
	}

	const sig = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
	const ihdr = Buffer.alloc(13);
	ihdr.writeUInt32BE(width, 0);
	ihdr.writeUInt32BE(height, 4);
	ihdr[8] = 8;  // bit depth
	ihdr[9] = 2;  // color type: RGB
	ihdr[10] = 0; // compression
	ihdr[11] = 0; // filter
	ihdr[12] = 0; // interlace

	return Buffer.concat([
		sig,
		chunk("IHDR", ihdr),
		chunk("IDAT", compressed),
		chunk("IEND", Buffer.alloc(0)),
	]);
}

function save(path, buf) {
	mkdirSync(dirname(path), { recursive: true });
	writeFileSync(path, buf);
	console.log(`✔ ${path}`);
}

// Color palette
const BG   = [26,  26,  26 ]; // #1a1a1a
const TEAL = [0,   188, 212]; // #00BCD4
const BLUE = [33,  150, 243]; // #2196F3
const ORNG = [255, 152, 0  ]; // #FF9800
const GRN  = [76,  175, 80 ]; // #4CAF50
const PURP = [156, 39,  176]; // #9C27B0

/** Draw a lightning bolt centered in the canvas. */
function boltDraw(x, y, w, h) {
	// Normalise to 0..1
	const nx = x / w;
	const ny = y / h;
	// Simple bolt polygon (approximate with scanline check)
	// Top-half: slants right-to-left, bottom-half: slants left-to-right
	const inBolt =
		(ny > 0.08 && ny < 0.45 && nx > 0.42 - ny * 0.5 && nx < 0.72 - ny * 0.3) ||
		(ny >= 0.45 && ny < 0.90 && nx > 0.28 + (ny - 0.45) * 0.4 && nx < 0.60 + (ny - 0.45) * 0.2);
	if (inBolt) return TEAL;
	// Rounded background
	const cx = w / 2, cy = h / 2, rx = w * 0.44, ry = h * 0.44;
	const dx = (x - cx) / rx, dy = (y - cy) / ry;
	if (dx * dx + dy * dy > 0.92) return [0, 0, 0]; // outside = transparent-ish (black)
	return BG;
}

const base = "be.indri.streamdeck.emoncms.sdPlugin";

// Action icon (40x40 @1x shown; also create @2x at 80x80)
save(`${base}/imgs/actions/feedvalue/icon.png`,    makePng(40, 40,   boltDraw));
save(`${base}/imgs/actions/feedvalue/icon@2x.png`, makePng(80, 80,   boltDraw));

// Category icon
save(`${base}/imgs/plugin/category-icon.png`,    makePng(28, 28, boltDraw));
save(`${base}/imgs/plugin/category-icon@2x.png`, makePng(56, 56, boltDraw));

// Marketplace / plugin icon (144x144)
function marketplaceDraw(x, y, w, h) {
	const nx = x / w, ny = y / h;
	// Four quadrants, each with a symbol colour
	const isLeft = nx < 0.5, isTop = ny < 0.5;
	// Inner padding
	const px = nx < 0.5 ? nx * 2 : (nx - 0.5) * 2;
	const py = ny < 0.5 ? ny * 2 : (ny - 0.5) * 2;
	let accent;
	if (isTop && isLeft)  accent = BLUE;  // home
	if (isTop && !isLeft) accent = ORNG;  // solar
	if (!isTop && isLeft) accent = GRN;   // battery
	if (!isTop && !isLeft) accent = PURP; // ev
	// Simple filled circle per quadrant
	const cx = 0.5, cy = 0.5, r = 0.28;
	const dx = px - cx, dy = py - cy;
	if (dx * dx + dy * dy < r * r) return accent;
	// Divider lines
	if (Math.abs(nx - 0.5) < 0.015 || Math.abs(ny - 0.5) < 0.015) return [40, 40, 40];
	return BG;
}
save(`${base}/imgs/plugin/marketplace.png`,    makePng(144, 144, marketplaceDraw));
save(`${base}/imgs/plugin/marketplace@2x.png`, makePng(288, 288, marketplaceDraw));
