import streamDeck, {
	action,
	DialAction,
	JsonObject,
	KeyAction,
	KeyDownEvent,
	SingletonAction,
	WillAppearEvent,
	WillDisappearEvent,
	DidReceiveSettingsEvent,
} from "@elgato/streamdeck";

type AnyAction<T extends JsonObject> = DialAction<T> | KeyAction<T>;

export type IconType = "home" | "solar" | "battery" | "ev" | "grid";

export type FeedSettings = {
	url: string;
	apikey: string;
	feedId: string;
	icon: IconType;
	unit: string;
	decimals: number;
	refreshInterval: number;
};

const ICON_COLORS: Record<IconType, string> = {
	home:    "#2196F3",
	solar:   "#FF9800",
	battery: "#4CAF50",
	ev:      "#9C27B0",
	grid:    "#FFC107",
};

function iconPath(type: IconType): string {
	switch (type) {
		case "home":
			return `
				<polygon points="36,6 50,20 22,20" fill="none" stroke="#2196F3" stroke-width="3" stroke-linejoin="round" stroke-linecap="round"/>
				<rect x="25" y="20" width="22" height="14" fill="none" stroke="#2196F3" stroke-width="3" rx="1" ry="1"/>
				<rect x="31" y="25" width="10" height="9" fill="#2196F3" rx="1" ry="1"/>`;
		case "solar":
			return `
				<circle cx="36" cy="17" r="8" fill="#FF9800"/>
				<circle cx="36" cy="4"  r="2.5" fill="#FF9800"/>
				<circle cx="36" cy="30" r="2.5" fill="#FF9800"/>
				<circle cx="23" cy="17" r="2.5" fill="#FF9800"/>
				<circle cx="49" cy="17" r="2.5" fill="#FF9800"/>
				<circle cx="27" cy="8"  r="2.5" fill="#FF9800"/>
				<circle cx="45" cy="26" r="2.5" fill="#FF9800"/>
				<circle cx="45" cy="8"  r="2.5" fill="#FF9800"/>
				<circle cx="27" cy="26" r="2.5" fill="#FF9800"/>`;
		case "battery":
			return `
				<rect x="11" y="11" width="46" height="19" rx="3" ry="3" fill="none" stroke="#4CAF50" stroke-width="3.5"/>
				<rect x="57" y="15" width="6" height="11" rx="2" ry="2" fill="#4CAF50"/>
				<rect x="15" y="15" width="28" height="11" rx="2" ry="2" fill="#4CAF50"/>`;
		case "ev":
			return `
				<path d="M41,4 L27,22 L37,22 L31,38 L45,20 L35,20 Z" fill="#9C27B0"/>`;
		case "grid":
			return `
				<line x1="36" y1="7"  x2="36" y2="34" stroke="#FFC107" stroke-width="2.5" stroke-linecap="round"/>
				<line x1="22" y1="11" x2="50" y2="11" stroke="#FFC107" stroke-width="2.5" stroke-linecap="round"/>
				<line x1="18" y1="21" x2="54" y2="21" stroke="#FFC107" stroke-width="2.5" stroke-linecap="round"/>
				<line x1="22" y1="11" x2="36" y2="21" stroke="#FFC107" stroke-width="2"   stroke-linecap="round"/>
				<line x1="50" y1="11" x2="36" y2="21" stroke="#FFC107" stroke-width="2"   stroke-linecap="round"/>
				<line x1="18" y1="21" x2="26" y2="34" stroke="#FFC107" stroke-width="2.5" stroke-linecap="round"/>
				<line x1="54" y1="21" x2="46" y2="34" stroke="#FFC107" stroke-width="2.5" stroke-linecap="round"/>
				<line x1="26" y1="34" x2="46" y2="34" stroke="#FFC107" stroke-width="2.5" stroke-linecap="round"/>`;
	}
}

function formatValue(raw: string, decimals: number): string {
	const num = parseFloat(raw);
	if (isNaN(num)) return raw.slice(0, 6);
	const abs = Math.abs(num);
	if (abs >= 100000) return (num / 1000).toFixed(0) + "k";
	if (abs >= 10000)  return (num / 1000).toFixed(1) + "k";
	if (abs >= 1000)   return num.toFixed(Math.min(decimals, 0));
	return num.toFixed(decimals);
}

function buildSvg(icon: IconType, value: string, unit: string, rawNum?: number): string {
	let color = ICON_COLORS[icon] ?? ICON_COLORS.home;
	if (unit === "W" && icon !== "solar" && rawNum !== undefined) {
		color = rawNum >= 0 ? "#f44336" : "#4CAF50";
	}
	const fontSize = value.length <= 4 ? 20 : value.length <= 6 ? 16 : 13;

	const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 72 72" width="72" height="72">
	<rect width="72" height="72" rx="8" ry="8" fill="#1a1a1a"/>
	<g>${iconPath(icon)}</g>
	<text x="36" y="52" font-family="Arial,sans-serif" font-size="${fontSize}" font-weight="bold"
	      fill="${color}" text-anchor="middle" dominant-baseline="middle">${value}</text>
	<text x="36" y="66" font-family="Arial,sans-serif" font-size="10"
	      fill="#888888" text-anchor="middle" dominant-baseline="middle">${unit}</text>
</svg>`;

	return `data:image/svg+xml;base64,${Buffer.from(svg).toString("base64")}`;
}

function buildErrorSvg(icon: IconType): string {
	const color = ICON_COLORS[icon] ?? ICON_COLORS.home;
	const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 72 72" width="72" height="72">
	<rect width="72" height="72" rx="8" ry="8" fill="#1a1a1a"/>
	<g>${iconPath(icon)}</g>
	<text x="36" y="52" font-family="Arial,sans-serif" font-size="14" font-weight="bold"
	      fill="#f44336" text-anchor="middle" dominant-baseline="middle">ERR</text>
	<text x="36" y="66" font-family="Arial,sans-serif" font-size="9"
	      fill="#888888" text-anchor="middle" dominant-baseline="middle">check settings</text>
</svg>`;
	return `data:image/svg+xml;base64,${Buffer.from(svg).toString("base64")}`;
}

@action({ UUID: "be.indri.streamdeck.emoncms.feedvalue" })
export class FeedValue extends SingletonAction<FeedSettings> {
	private timers = new Map<string, ReturnType<typeof setInterval>>();

	override async onWillAppear(ev: WillAppearEvent<FeedSettings>): Promise<void> {
		await this.startPolling(ev.action, ev.payload.settings);
	}

	override async onWillDisappear(ev: WillDisappearEvent<FeedSettings>): Promise<void> {
		this.stopPolling(ev.action.id);
	}

	override async onDidReceiveSettings(ev: DidReceiveSettingsEvent<FeedSettings>): Promise<void> {
		this.stopPolling(ev.action.id);
		await this.startPolling(ev.action, ev.payload.settings);
	}

	override async onKeyDown(ev: KeyDownEvent<FeedSettings>): Promise<void> {
		await this.fetchAndUpdate(ev.action, ev.payload.settings);
	}

	private async startPolling(
		act: AnyAction<FeedSettings>,
		settings: FeedSettings
	): Promise<void> {
		await this.fetchAndUpdate(act, settings);
		const intervalMs = Math.max(2, settings.refreshInterval ?? 60) * 1000;
		const timer = setInterval(() => this.fetchAndUpdate(act, settings), intervalMs);
		this.timers.set(act.id, timer);
	}

	private stopPolling(actionId: string): void {
		const timer = this.timers.get(actionId);
		if (timer !== undefined) {
			clearInterval(timer);
			this.timers.delete(actionId);
		}
	}

	private async fetchAndUpdate(
		act: AnyAction<FeedSettings>,
		settings: FeedSettings
	): Promise<void> {
		const icon = settings.icon ?? "home";

		if (!settings.url || !settings.feedId) {
			await act.setImage(buildErrorSvg(icon));
			return;
		}

		try {
			const base = settings.url.replace(/\/+$/, "");
			const apiParam = settings.apikey ? `&apikey=${encodeURIComponent(settings.apikey)}` : "";
			const url = `${base}/feed/value.json?id=${encodeURIComponent(settings.feedId)}${apiParam}`;

			const res = await fetch(url, { signal: AbortSignal.timeout(8000) });
			if (!res.ok) throw new Error(`HTTP ${res.status}`);

			const raw = (await res.text()).trim().replace(/^"|"$/g, "");
			const decimals = settings.decimals ?? 1;
			const display = formatValue(raw, decimals);
			const unit = settings.unit ?? "";
			const rawNum = parseFloat(raw);

			await act.setImage(buildSvg(icon, display, unit, isNaN(rawNum) ? undefined : rawNum));
		} catch (err) {
			streamDeck.logger.error(`EmonCms fetch error: ${err}`);
			await act.setImage(buildErrorSvg(icon));
		}
	}
}
