/*
 * Noobs Are Coming - All Shop
 * A catalogue-first shop replacement for Noobs Are Coming 1.3.2.
 *
 * This module runs in the renderer's main world. It is loaded from
 * resources/mods/noobs-allshop/main.js by a tiny external loader that the
 * installer appends to scripts/project/main.js inside app.asar.
 */

const AS_MOD_ID = "noobs-allshop"
const AS_VERSION = "1.2.1"
const AS_LOG = "[NoobsAllShop]"
const AS_HIDE_UNAVAILABLE_KEY = "noobs-allshop.hideUnavailable"
// Zero-price unlimited items only exist in the cheat shop. The quantity still
// has to be a finite number so "Max" and the total price stay well-defined.
const AS_MAX_ZERO_PRICE_QTY = 9999
// Bulk unlimited purchases are applied in chunks so a large soul balance cannot
// freeze the renderer while thousands of units are being added.
const AS_BULK_THRESHOLD = 20
const AS_BULK_START_CHUNK = 500
const AS_BULK_MIN_CHUNK = 100
const AS_BULK_MAX_CHUNK = 20000
const AS_BULK_FRAME_BUDGET_MS = 8

let R = null // game runtime
let U = null // global Utils helper from the game
let T = null // UI strings
let scanTimer = null
let styleEl = null
let bootErrorShown = false
let menuBackPatched = false
let escapeGuardInstalled = false
let saveQueueInstalled = false
let currentRunSaveQueue = Promise.resolve()
let hideUnavailablePreference = null
const states = new Map()

const STRINGS = {
	zh: {
		search: "搜索名称、羁绊或内部名…",
		all: "全部",
		attacks: "攻击",
		items: "道具",
		products: "共 {n} 件商品",
		ready: "出发",
		cancelReady: "取消准备",
		readyTeam: "准备",
		hint: "方向键 / 摇杆移动 · 确认购买 · B / Esc / 右键返回 · 点击右侧属性筛选",
		countShort: "{n} 件",
		cheaterActive: "作弊者生效",
		cheaterActivated: "作弊者已生效：限定道具持有上限翻倍",
		cheaterNote: "作弊者生效：持有上限 {owned}/{cap}",
		unlimited: "不限量",
		unlimitedNote: "已拥有 {owned} · 无持有上限，可任意购买",
		hideUnavailable: "隐藏不可购买",
		hideUnavailableTitle: "隐藏当前无法购买的商品（已售罄、未解锁、受限、武器槽已满或灵魂不足）",
		bulkPurchasing: "正在购买… {done}/{total}",
		bulkBlocked: "正在处理购买，请稍候…",
		emptyUnavailable: "当前没有可购买的商品",
		emptyStat: "没有影响“{stat}”的商品",
		closeShop: "关闭全商品",
		closeShopTitle: "关闭全商品商店，回到原版商店界面",
		reopenShop: "全商品商店",
		reopenShopTitle: "重新打开全商品商店",
		rightClickBack: "右键快速返回",
		detailLabel: "商品详情",
		quality: "品质",
		selectQuality: "可选品质",
		quantity: "数量",
		max: "最大",
		total: "合计",
		buy: "购买",
		back: "返回",
		close: "关闭",
		soldOut: "已售罄",
		noFunds: "灵魂不足",
		noSlots: "武器槽已满",
		ownedHigher: "已拥有同品质或更高品质",
		lockedWave: "第 {wave} 波解锁",
		weapon: "攻击",
		item: "道具",
		remaining: "本次可买 {n}",
		ownedLimit: "已拥有 {owned} / 上限 {limit}",
		ownedCap: "已拥有 {owned} · 本商店限购 {cap}",
		weaponSlots: "武器槽 {used}/{total} · 本次可买 {stock}",
		upgradeReplace: "购买后升级现有装备，不占用新武器槽。",
		empty: "没有找到匹配的商品",
		success: "已购买：{name} ×{qty}",
		successUpgrade: "已升级：{name}",
		failed: "购买失败",
		priceChanged: "价格已变化，本次已取消。",
		buyBlocked: "当前无法购买",
		loading: "正在读取商品数据…",
		qualities: ["普通", "优秀", "稀有", "史诗", "传说", "神话", "远古"],
		detailUpgradeNote: "升级",
		coinsShort: "还差 {n}",
	},
	en: {
		search: "Search name, synergy or internal name…",
		all: "All",
		attacks: "Attacks",
		items: "Items",
		products: "{n} products",
		ready: "Next Wave",
		cancelReady: "Cancel Ready",
		readyTeam: "Ready",
		hint: "D-pad / stick to move · Confirm to buy · B / Esc / right-click to go back · Click a stat to filter",
		countShort: "{n} items",
		cheaterActive: "Cheater active",
		cheaterActivated: "Cheater active: limited item hold caps are doubled",
		cheaterNote: "Cheater active: hold limit {owned}/{cap}",
		unlimited: "Unlimited",
		unlimitedNote: "Owned {owned} · no hold limit, buy as many as you like",
		hideUnavailable: "Hide unavailable",
		hideUnavailableTitle: "Hide products you cannot currently buy (sold out, locked, restricted, no weapon slots, or not enough souls)",
		bulkPurchasing: "Purchasing… {done}/{total}",
		bulkBlocked: "A purchase is already in progress",
		emptyUnavailable: "No products are available to buy right now",
		emptyStat: "No products affect {stat}",
		closeShop: "Vanilla Shop",
		closeShopTitle: "Close All Shop and return to the original shop screen",
		reopenShop: "All Shop",
		reopenShopTitle: "Open All Shop again",
		rightClickBack: "Right-click to go back",
		detailLabel: "Item details",
		quality: "Quality",
		selectQuality: "Available",
		quantity: "Quantity",
		max: "Max",
		total: "Total",
		buy: "Buy",
		back: "Back",
		close: "Close",
		soldOut: "Sold out",
		noFunds: "Not enough souls",
		noSlots: "Weapon slots full",
		ownedHigher: "Already owned at this quality or higher",
		lockedWave: "Unlocks on wave {wave}",
		weapon: "Attack",
		item: "Item",
		remaining: "{n} available",
		ownedLimit: "Owned {owned} / limit {limit}",
		ownedCap: "Owned {owned} · shop limit {cap}",
		weaponSlots: "Weapon slots {used}/{total} · {stock} available",
		upgradeReplace: "Upgrades your existing item without using a new weapon slot.",
		empty: "No matching products",
		success: "Purchased: {name} ×{qty}",
		successUpgrade: "Upgraded: {name}",
		failed: "Purchase failed",
		priceChanged: "The price changed, so the purchase was cancelled.",
		buyBlocked: "Cannot buy right now",
		loading: "Loading catalogue…",
		qualities: ["Common", "Uncommon", "Rare", "Epic", "Legendary", "Mythic", "Ancient"],
		detailUpgradeNote: "Upgrade",
		coinsShort: "{n} short",
	},
}

function chooseStrings() {
	let raw = ""
	try {
		raw = String(R.settings?.Language || R.translation?.currentLang || navigator.language || "en")
	} catch (_) {
		raw = String(navigator.language || "en")
	}
	raw = raw.toLowerCase()
	return raw.startsWith("zh") ? STRINGS.zh : STRINGS.en
}

function t(key, vars) {
	let s = T?.[key] ?? STRINGS.en[key] ?? key
	if (typeof s !== "string") return s
	if (vars) {
		for (const [k, v] of Object.entries(vars)) s = s.replaceAll("{" + k + "}", String(v))
	}
	return s
}

function escapeHtml(value) {
	return String(value ?? "")
		.replaceAll("&", "&amp;")
		.replaceAll("<", "&lt;")
		.replaceAll(">", "&gt;")
		.replaceAll('"', "&quot;")
		.replaceAll("'", "&#39;")
}

function formatNumber(n) {
	try {
		return Number(n).toLocaleString("en-US")
	} catch (_) {
		return String(n)
	}
}

function log(...args) {
	try {
		console.log(AS_LOG, ...args)
	} catch (_) {
		// ignore
	}
}

function warn(...args) {
	try {
		console.warn(AS_LOG, ...args)
	} catch (_) {
		// ignore
	}
}

function sleep(ms) {
	return new Promise((resolve) => setTimeout(resolve, ms))
}

function hasClass(el, name) {
	return !!el && el.classList && el.classList.contains(name)
}

function getHideUnavailablePreference() {
	if (hideUnavailablePreference !== null) return hideUnavailablePreference
	try {
		hideUnavailablePreference = window.localStorage.getItem(AS_HIDE_UNAVAILABLE_KEY) === "1"
	} catch (_) {
		hideUnavailablePreference = false
	}
	return hideUnavailablePreference
}

function setHideUnavailablePreference(value) {
	hideUnavailablePreference = !!value
	try {
		window.localStorage.setItem(AS_HIDE_UNAVAILABLE_KEY, hideUnavailablePreference ? "1" : "0")
	} catch (_) {
		// A blocked storage backend must not stop the toggle from working.
	}
}

function installStyles() {
	if (styleEl) return
	const cssText = globalThis.__noobsAllShopCss || ""
	styleEl = document.createElement("style")
	styleEl.id = "noobs-allshop-style"
	styleEl.textContent = cssText
	document.head.appendChild(styleEl)
	try {
		delete globalThis.__noobsAllShopCss
	} catch (_) {
		// ignore
	}
}

function showFatal(message) {
	try {
		let box = document.getElementById("noobs-allshop-fatal")
		if (!box) {
			box = document.createElement("div")
			box.id = "noobs-allshop-fatal"
			Object.assign(box.style, {
				position: "fixed",
				left: "12px",
				right: "12px",
				bottom: "12px",
				zIndex: "2147483647",
				padding: "10px 14px",
				borderRadius: "8px",
				border: "1px solid #ff8a9a",
				background: "rgba(40, 6, 16, .96)",
				color: "#ffd7dc",
				font: "13px/1.4 Segoe UI, sans-serif",
				whiteSpace: "pre-wrap",
				pointerEvents: "auto",
			})
			box.title = "Click to dismiss"
			box.addEventListener("click", () => box.remove())
			document.body.appendChild(box)
		}
		box.textContent = `${AS_LOG} ${message}`
	} catch (_) {
		// ignore
	}
	if (bootErrorShown) return
	bootErrorShown = true
	warn(message)
}

function waveCount() {
	return Number(R?.waveManager?.waveCount ?? 0)
}

function layoutName() {
	try {
		return R?.layout?.name || ""
	} catch (_) {
		return ""
	}
}

function unlockWaveFor(variant) {
	const evo = Number(variant?.evolution ?? 0)
	if (evo <= 0) return 1
	if (evo === 1) return 2
	if (evo === 2) return 3
	return 7
}

function qualityName(variant) {
	const names = t("qualities")
	const list = Array.isArray(names) ? names : STRINGS.en.qualities
	const i = Math.max(0, Math.min(list.length - 1, Number(variant?.evolution ?? 0)))
	return list[i] || String(variant?.evolution ?? 0)
}

function tierColor(variant) {
	try {
		return R.tierColors["TIER_" + variant.evoVisu] || "#ffffff"
	} catch (_) {
		return "#ffffff"
	}
}

function tierDark(variant) {
	try {
		return R.tierColors["TIER_" + variant.evoVisu + "_DARK"] || "#20132f"
	} catch (_) {
		return "#20132f"
	}
}

function hasCheatUnique(player) {
	try {
		return !!player?.effects?.GetBool?.("Cheat_Unique")
	} catch (_) {
		return false
	}
}

function statDisplayName(stat) {
	try {
		return R.translation.Get("STAT_" + stat) || stat
	} catch (_) {
		return stat
	}
}

// Collect the stats a product can visibly change. This walks every branch of
// the effect tree, including conditional effects (e.g. "when hit").
function collectAffectedStats(effects, out, context, seen) {
	if (!Array.isArray(effects) || !out) return
	const visited = seen || new Set()
	const directTypes = new Set(["Stat", "Modif_Stat", "Stat_Capped", "Stat_Set", "StatPercent", "LevelUp"])

	for (const effect of effects) {
		if (!effect || typeof effect !== "object" || visited.has(effect)) continue
		visited.add(effect)
		const effectName = String(effect.effectName || effect.name || "")
		const type = effectName.split("|")[0]

		if (type === "GivePrimaryStats") {
			for (const stat of context.primaryStats) out.add(stat)
		} else if (type === "Scaled") {
			if (context.validStats.has(effect.Stat_To)) out.add(effect.Stat_To)
		} else if (type === "Convert") {
			if (context.validStats.has(effect.Stat_From)) out.add(effect.Stat_From)
			if (context.validStats.has(effect.Stat_To)) out.add(effect.Stat_To)
		} else if (directTypes.has(type) && typeof effect.Stat === "string" && context.validStats.has(effect.Stat)) {
			out.add(effect.Stat)
		}

		if (Array.isArray(effect.effects)) collectAffectedStats(effect.effects, out, context, visited)
	}
}

function isTypingIn(state) {
	return !!(state?.typing && state.el?.contains(document.activeElement))
}

function beginTyping(state) {
	if (!state || state.typing) return
	state.typing = true
	state.previousMoveIgnore = state.player.UI_Move_Ignore
	state.player.UI_Move_Ignore = true
}

function endTyping(state) {
	if (!state?.typing) return
	state.typing = false
	if (state.player) state.player.UI_Move_Ignore = state.previousMoveIgnore ?? false
}

function ensureCatalogPatches(player) {
	if (!player?.SN) return
	if (!player.SN.__allshopPressWrapped) {
		const original = player.SN.press
		player.SN.press = function (...args) {
			const state = states.get(player)
			if (state?.active && isTypingIn(state)) return false
			return original.apply(this, args)
		}
		player.SN.__allshopPressWrapped = true
	}
}

function patchMenuBack() {
	if (menuBackPatched || !R?.menu) return
	for (const methodName of ["Back_Keyboard", "Back_Gamepad"]) {
		const original = R.menu[methodName]
		if (typeof original !== "function") continue
		R.menu[methodName] = function (player, ...rest) {
			const state = player ? states.get(player) : null
			if (state?.active) {
				if (isTypingIn(state)) {
					document.activeElement?.blur?.()
					return
				}
				if (state.modal) {
					closeModal(state)
					return
				}
			}
			return original.call(this, player, ...rest)
		}
	}
	menuBackPatched = true
}

function installEscapeGuard() {
	if (escapeGuardInstalled) return
	// Escape is also the game's pause key. While an All Shop detail window is
	// open, use Escape only to close that window so it cannot pause the game.
	window.addEventListener(
		"keydown",
		(event) => {
			if (event.key !== "Escape") return
			const p0State = states.get(R?.player)
			let state = p0State?.active && p0State.modal ? p0State : null
			if (!state) {
				for (const candidate of states.values()) {
					if (candidate.active && candidate.modal) {
						state = candidate
						break
					}
				}
			}
			if (!state) return
			// Text inputs inside the dialog get the first Escape to cancel the
			// edit; a second Escape closes the dialog as before.
			if (isTypingIn(state)) return
			event.preventDefault()
			event.stopImmediatePropagation()
			closeModal(state)
		},
		true
	)
	escapeGuardInstalled = true
}

function installSaveQueue() {
	const save = R?.save
	if (saveQueueInstalled || !save || typeof save.CurrentRun_Save !== "function") return
	const original = save.CurrentRun_Save
	// The native inventory refresh and the purchase itself both request a run
	// save. They write the same .tmp file, so overlapping writes can leave
	// trailing bytes in current_run.json. Serialize every run save through one
	// promise chain; the newest queued snapshot is written last.
	save.CurrentRun_Save = function (data) {
		const queued = currentRunSaveQueue.then(() => original.call(save, data))
		currentRunSaveQueue = queued.catch((error) => {
			warn("Could not save current run", error)
		})
		return currentRunSaveQueue
	}
	saveQueueInstalled = true
}

// ---------------------------------------------------------------------------
// Catalogue model
// ---------------------------------------------------------------------------

function buildCatalogue(state) {
	const shop = state.shop
	const service = shop.service
	service.Init_BasePools()
	const restrict = shop.Weps_Get_OnlysAndNones()
	const noTags = service.Get_NoTags()
	const cheatUnique = hasCheatUnique(state.player)
	const statsContext = {
		primaryStats: (state.player.stats?.primaryStats || []).filter((stat) => stat && stat !== "!sep"),
		validStats: new Set(Object.keys(state.player.stats?.stats || {})),
	}

	const groups = new Map()
	const source = Array.isArray(service.basePool) ? service.basePool : []

	for (const variant of source) {
		if (!variant || !variant.name) continue
		if (!(variant.itemType === "Weapon" || variant.itemType === "Item")) continue
		if (!(variant.itemDrop > 0)) continue
		if (variant.IsWip) continue

		if (variant.itemType === "Weapon") {
			if (restrict.onlys && !variant.HasTags_Any(restrict.onlys)) continue
			if (restrict.nones && variant.HasTags_Any(restrict.nones)) continue
		} else {
			if (cheatUnique && String(variant.name).includes("Cheater")) continue
			if (noTags.length && noTags.some((tag) => variant.HasTag(tag))) continue
			if (!variant.effects || variant.effects.length === 0) continue
		}

		let group = groups.get(variant.name)
		if (!group) {
			group = {
				key: variant.name,
				name: variant.name,
				variants: [],
				affectedStats: new Set(),
			}
			groups.set(variant.name, group)
		}
		if (!group.variants.includes(variant)) group.variants.push(variant)
		collectAffectedStats(variant.effects, group.affectedStats, statsContext)
	}

	const result = []
	for (const group of groups.values()) {
		group.variants.sort((a, b) => Number(a.evolution) - Number(b.evolution))
		const base = group.variants[0]
		group.base = base
		group.itemType = base.itemType
		try {
			group.displayName = U.GetItemDisplayName(base.name)
		} catch (_) {
			group.displayName = base.name
		}
		if (!group.displayName) group.displayName = base.name
		group.searchText = [
			group.displayName,
			group.name.replaceAll("_", " "),
			...group.variants.flatMap((v) => (v.Synergies || [])),
			...group.variants.flatMap((v) => [...(v.tags || [])]),
		]
			.join(" ")
			.toLowerCase()
		result.push(group)
	}

	result.sort((a, b) => {
		if (a.itemType !== b.itemType) return a.itemType === "Weapon" ? -1 : 1
		return String(a.displayName).localeCompare(String(b.displayName), T === STRINGS.zh ? "zh-Hans-CN" : "en")
	})
	return result
}

function currentCoins(player) {
	return Number(player?.coins ?? 0)
}

function calcPrice(player, item) {
	const shop = player.shop
	if (shop.cheatShop) return 0

	const stat_Price_Items = player.stats.GetStatValue("Price_Items")
	const stat_Price_Attacks = player.stats.GetStatValue("Price_Attacks")
	const waveManager = R.waveManager

	if (item.itemType === "Weapon") {
		const wepCount = player.inventoryWeps.items.length
		if (wepCount >= 3 && item.defaultPrice) {
			if (item.evolution === 0) item.price = 25
			else if (item.evolution === 1) item.price = 40
		}
	}

	let price = Number(item.price ?? 0)
	let wave = Number(waveManager.waveCount ?? 0)
	if (waveManager.difficulty === 1) wave -= 15
	if (waveManager.difficulty === 2) wave -= 13
	if (waveManager.difficulty === 3) wave -= 12
	if (waveManager.difficulty === 4) wave -= 10
	if (waveManager.difficulty === 5) wave -= 9
	wave = Math.max(0, wave)

	price += price * wave * 0.07
	price *= Number(waveManager.endless_Price_Inflation ?? 1)
	if (item.upgradable_upgrade) price *= 0.5

	// All Shop uses a neutral 1.0 price modifier (the native shop rolls 0.9–1.1).
	if (item.itemType === "Weapon") price *= stat_Price_Attacks
	else price *= stat_Price_Items

	price = Math.round(price)
	if (!Number.isFinite(price)) price = 0
	return Math.max(0, price)
}

function itemInventoryCount(player, item) {
	const inv = player.inventory
	const matching = inv.items.filter((entry) => entry.nameEvo === item.nameEvo)
	if (!matching.length) return 0
	if (matching.some((entry) => entry.noStack)) return matching.length
	return matching.reduce((sum, entry) => sum + Number(entry.quantity ?? 0), 0)
}

// Regular items without a finite hold limit. Weapons, upgradable entries,
// uniques and limited items keep their own native restrictions. Rock's giant
// Limit value (999999999) is the game's way of saying "unlimited" as well.
function hasNoHoldLimit(variant) {
	if (!variant || variant.itemType !== "Item" || variant.upgradable) return false
	const rawLimit = Number(variant.limitCount ?? Infinity)
	return !Number.isFinite(rawLimit) || rawLimit >= 100000
}

function evaluateVariant(state, variant) {
	const player = state.player
	const result = {
		price: 0,
		stock: 0,
		reason: "",
		owned: 0,
		limit: 0,
		limitBoosted: false,
		unlimited: false,
		upgrade: false,
		unlockWave: unlockWaveFor(variant),
	}

	try {
		result.price = calcPrice(player, variant)
	} catch (error) {
		warn("Could not compute price for", variant.nameEvo, error)
		result.reason = "error"
		return result
	}

	if (waveCount() < result.unlockWave) {
		result.reason = "locked"
		return result
	}

	if (variant.itemType === "Weapon") {
		const inv = player.inventoryWeps
		let canEquip = true
		try {
			const ret = state.shop.Item_CanEquip(variant, inv, false)
			canEquip = !!ret?.[0]
		} catch (error) {
			warn("Item_CanEquip failed", variant.nameEvo, error)
			canEquip = false
		}
		if (!canEquip) {
			result.reason = "restricted"
			return result
		}

		const sameName = inv.items.filter((entry) => entry.name === variant.name)
		result.owned = sameName.length
		result.limit = 1

		if (variant.upgradable) {
			result.upgrade = sameName.some((entry) => entry.evolution < variant.evolution)
			const higher = sameName.some((entry) => entry.evolution >= variant.evolution)
			if (higher) {
				result.reason = "ownedHigher"
				return result
			}
			if (result.upgrade) {
				result.stock = 1
				return result
			}
		}

		const free = Math.max(0, Number(inv.slotCount ?? 0) - inv.items.length)
		if (free <= 0) {
			result.reason = "noSlots"
			return result
		}
		result.stock = free
		return result
	}

	// Upgrades / items
	const inv = player.inventory
	const rawLimit = Number(variant.limitCount ?? Infinity)
	result.limit = rawLimit
	result.owned = itemInventoryCount(player, variant)

	const sameName = inv.items.filter((entry) => entry.name === variant.name)
	if (variant.upgradable) {
		result.limit = 1
		if (sameName.some((entry) => entry.evolution > variant.evolution)) {
			result.reason = "ownedHigher"
			return result
		}
		if (sameName.some((entry) => entry.evolution >= variant.evolution)) {
			result.reason = "ownedHigher"
			return result
		}
		result.upgrade = sameName.some((entry) => entry.evolution < variant.evolution)
		result.stock = 1
		return result
	}

	// Non-limited items are truly unlimited in All Shop: only the soul balance
	// and the game's own inventory rules constrain how many can be bought.
	if (hasNoHoldLimit(variant)) {
		result.unlimited = true
		result.limit = Infinity
		result.stock = Infinity
		return result
	}

	let cap = rawLimit
	if (hasCheatUnique(player)) {
		// With Cheat_Unique the native shop can roll an exhausted unique/limited
		// item again while its owned count is below twice its limit. A catalogue
		// always shows everything, so expose that as a doubled hold limit.
		cap *= 2
		result.limitBoosted = true
	}
	result.limit = cap
	result.stock = Math.max(0, cap - result.owned)
	if (result.stock <= 0) result.reason = "soldOut"
	return result
}

function getMaxBuyable(state, variant) {
	const ev = evaluateVariant(state, variant)
	if (ev.stock <= 0) return 0
	if (ev.price <= 0) {
		if (Number.isFinite(ev.stock)) return ev.stock
		return AS_MAX_ZERO_PRICE_QTY
	}
	const affordable = Math.floor(Math.max(0, currentCoins(state.player)) / ev.price)
	if (!Number.isFinite(affordable)) return AS_MAX_ZERO_PRICE_QTY
	if (ev.unlimited) return Math.max(0, affordable)
	return Math.max(0, Math.min(ev.stock, affordable))
}

function groupIsUnavailable(state, group) {
	for (const variant of group.variants) {
		if (getMaxBuyable(state, variant) > 0) return false
	}
	return true
}

function defaultVariant(state, group) {
	const w = waveCount()
	const unlocked = group.variants.filter((v) => w >= unlockWaveFor(v))
	const pool = unlocked.length ? unlocked : group.variants
	const inStock = pool.filter((v) => evaluateVariant(state, v).stock > 0)
	const list = inStock.length ? inStock : pool
	return list[list.length - 1] || group.variants[0]
}

function selectedVariant(state, group) {
	let chosen = null
	const evo = state.selection.get(group.key)
	if (evo !== undefined) {
		chosen = group.variants.find((v) => v.evolution === evo) || null
	}
	if (!chosen) {
		chosen = defaultVariant(state, group)
		state.selection.set(group.key, chosen.evolution)
	}
	// With the unavailable filter on, show a quality that can actually be bought
	// when the remembered one is sold out, unaffordable or otherwise blocked.
	if (state.hideUnavailable && getMaxBuyable(state, chosen) <= 0) {
		const alternative = group.variants.find((variant) => getMaxBuyable(state, variant) > 0)
		if (alternative) return alternative
	}
	return chosen
}

function filteredGroups(state) {
	const q = state.query.trim().toLowerCase()
	const list = state.groups || []
	const cheatUnique = hasCheatUnique(state.player)
	return list.filter((group) => {
		if (cheatUnique && String(group.name).includes("Cheater")) return false
		if (state.tab === "weapon" && group.itemType !== "Weapon") return false
		if (state.tab === "item" && group.itemType !== "Item") return false
		if (state.statFilter && !group.affectedStats?.has(state.statFilter)) return false
		if (q && !group.searchText.includes(q)) return false
		if (state.hideUnavailable && groupIsUnavailable(state, group)) return false
		return true
	})
}

// ---------------------------------------------------------------------------
// Rendering
// ---------------------------------------------------------------------------

function setNavigation(state, container) {
	try {
		if (container) {
			state.navContainer = container
			state.player.SN.set({
				navigableFilter: (elem) => container.contains(elem),
			})
		} else {
			state.navContainer = null
			state.player.SN.set({ navigableFilter: null })
		}
	} catch (error) {
		warn("Could not set navigation filter", error)
	}
}

function focusElement(state, el) {
	if (!state?.active || !el || !el.isConnected || !el.classList.contains("focusable")) return false
	try {
		state.player.SN.focus(el)
		return true
	} catch (error) {
		warn("Could not focus element", error)
		return false
	}
}

function focusElementLater(state, el) {
	if (!el) return
	requestAnimationFrame(() => {
		if (state.active && el.isConnected && !isTypingIn(state)) focusElement(state, el)
	})
}

function makeFocusable(state, el, handler) {
	if (!el) return
	U.Elem_FocusableOutline(el)
	el.classList.add("focusable")
	const activate = (event) => {
		event?.preventDefault?.()
		event?.stopPropagation?.()
		try {
			handler(event)
		} catch (error) {
			showFatal("Action failed: " + error.message)
			warn(error)
		}
	}
	el.addEventListener("sn:pressed", activate)
	el.addEventListener("sn:focused", () => {
		try {
			el.scrollIntoView({ block: "nearest", inline: "nearest" })
		} catch (_) {
			// ignore
		}
	})
}

function updateNarrow(state) {
	const width = state.el?.getBoundingClientRect?.().width || 0
	state.el.classList.toggle("as-narrow", width > 0 && width < 640)
}

function updateToolbar(state) {
	const el = state.el
	if (!el) return
	for (const button of el.querySelectorAll(".as-tab")) {
		const active = button.dataset.tab === state.tab
		button.classList.toggle("is-active", active)
		button.setAttribute("aria-selected", active ? "true" : "false")
	}
	const count = el.querySelector(".as-count")
	if (count) {
		let text = t("countShort", { n: state.visibleGroups?.length ?? state.groups?.length ?? 0 })
		if (state.statFilter) text += " · " + statDisplayName(state.statFilter)
		if (hasCheatUnique(state.player)) text += " · " + t("cheaterActive")
		count.textContent = text
	}
	const ready = el.querySelector(".as-ready")
	if (ready) {
		const isReady = !R.singlePlayer && !!state.shop.validate
		ready.textContent = R.singlePlayer ? t("ready") : isReady ? t("cancelReady") : t("readyTeam")
		ready.classList.toggle("is-ready", isReady)
	}
	const hideToggle = el.querySelector(".as-hide-unavailable")
	if (hideToggle) {
		hideToggle.classList.toggle("is-active", !!state.hideUnavailable)
		hideToggle.setAttribute("aria-pressed", state.hideUnavailable ? "true" : "false")
	}
}

function showToast(state, message, isError = false) {
	const el = state.el?.querySelector(".as-toast")
	if (!el) return
	el.textContent = message
	el.classList.toggle("is-error", isError)
	el.classList.add("is-visible")
	clearTimeout(state.toastTimer)
	state.toastTimer = setTimeout(() => el.classList.remove("is-visible"), 2200)
}

function renderGrid(state, options = {}) {
	const {
		focusAfter = false,
		preferKey = state.lastCardKey || null,
		keepFocusOn = null,
	} = options
	if (!state.active || !state.el) return

	const grid = state.el.querySelector(".as-grid")
	if (!grid) return
	const groups = filteredGroups(state)
	state.visibleGroups = groups

	const html = []
	for (const group of groups) {
		const variant = selectedVariant(state, group)
		const ev = evaluateVariant(state, variant)
		const poor = ev.price > 0 && currentCoins(state.player) < ev.price
		const soldOut = ev.stock <= 0
		const itemTypeLabel = group.itemType === "Weapon" ? t("weapon") : t("item")
		const sub = `${itemTypeLabel} · ${qualityName(variant)}`
		let stockLabel = ev.unlimited ? t("unlimited") : t("remaining", { n: ev.stock })
		if (soldOut) stockLabel = ev.reason === "noSlots" ? t("noSlots") : ev.reason === "ownedHigher" ? t("ownedHigher") : t("soldOut")
		else if (ev.reason === "restricted") stockLabel = t("buyBlocked")

		html.push(`
			<button type="button" class="as-card${soldOut ? " is-soldout" : ""}" data-key="${escapeHtml(group.key)}"
				style="--tier:${escapeHtml(tierColor(variant))};--tier-dark:${escapeHtml(tierDark(variant))}">
				<span class="as-card-top">
					<span class="as-card-icon"><img src="${escapeHtml(variant.img)}" draggable="false" alt=""
						onerror="this.onerror=null;this.src='random_icon.png';"></span>
					<span class="as-card-text">
						<span class="as-card-name">${escapeHtml(group.displayName)}</span>
						<span class="as-card-sub">${escapeHtml(sub)}</span>
					</span>
				</span>
				<span class="as-card-bottom">
					<span class="as-price${poor ? " is-poor" : ""}"><img src="coin_icon_gray.png" alt="">${ev.price <= 0 ? "0" : formatNumber(ev.price)}</span>
					<span class="as-card-stock${soldOut ? " is-empty" : ""}">${escapeHtml(stockLabel)}</span>
				</span>
			</button>
		`)
	}

	const emptyText = state.statFilter
		? t("emptyStat", { stat: statDisplayName(state.statFilter) })
		: state.hideUnavailable && !state.query.trim()
			? t("emptyUnavailable")
			: t("empty")
	grid.innerHTML = html.length ? html.join("") : `<div class="as-empty">${escapeHtml(emptyText)}</div>`

	for (const card of grid.querySelectorAll(".as-card")) {
		const group = state.groups.find((candidate) => candidate.key === card.dataset.key)
		if (!group) continue
		makeFocusable(state, card, () => {
			state.lastCardKey = group.key
			openModal(state, group)
		})
		card.addEventListener("sn:focused", () => {
			state.lastCardKey = group.key
		})
	}

	updateToolbar(state)
	updateNarrow(state)

	if (focusAfter && !state.modal && !isTypingIn(state)) {
		const target = findCard(state, preferKey) || grid.querySelector(".as-card.focusable") || state.el.querySelector(".as-tab.focusable")
		if (target) focusElement(state, target)
	} else if (keepFocusOn) {
		focusElement(state, keepFocusOn)
	}
}

function findCard(state, key) {
	if (!state?.el || !key) return null
	for (const card of state.el.querySelectorAll(".as-card")) {
		if (card.dataset.key === key) return card
	}
	return null
}

function qualityChipsHtml(state, group, selected) {
	const w = waveCount()
	return group.variants
		.map((variant) => {
			const unlock = unlockWaveFor(variant)
			const color = tierColor(variant)
			if (w < unlock) {
				return `<span class="as-chip is-locked" title="${escapeHtml(t("lockedWave", { wave: unlock }))}">${escapeHtml(qualityName(variant))}<small>W${unlock}</small></span>`
			}
			const ev = evaluateVariant(state, variant)
			const selectedClass = variant.evolution === selected.evolution ? " is-selected" : ""
			const stockText = ev.unlimited ? t("unlimited") : t("remaining", { n: ev.stock })
			const title = ev.stock > 0 ? `${formatNumber(ev.price)} · ${stockText}` : t("soldOut")
			const stockMark = ev.stock > 0 ? "" : `<small>0</small>`
			return `<button type="button" class="as-chip as-quality-chip${selectedClass}" style="--chip-tier:${escapeHtml(color)}" data-evo="${variant.evolution}" title="${escapeHtml(title)}"><span class="as-chip-dot"></span>${escapeHtml(qualityName(variant))}${stockMark}</button>`
		})
		.join("")
}

function noteFor(state, group, variant, ev) {
	const player = state.player
	if (waveCount() < ev.unlockWave) return { text: t("lockedWave", { wave: ev.unlockWave }), warning: true }
	if (ev.reason === "restricted") return { text: t("buyBlocked"), warning: true }
	if (ev.reason === "ownedHigher") return { text: t("ownedHigher"), warning: true }
	if (ev.reason === "noSlots") return { text: t("noSlots"), warning: true }
	if (ev.reason === "error") return { text: t("failed"), warning: true }
	if (variant.itemType === "Weapon") {
		const inv = player.inventoryWeps
		if (variant.upgradable && ev.upgrade) return { text: t("upgradeReplace"), warning: false }
		return { text: t("weaponSlots", { used: inv.items.length, total: inv.slotCount, stock: ev.stock }), warning: ev.stock <= 0 }
	}
	if (variant.upgradable && ev.upgrade) return { text: t("upgradeReplace"), warning: false }
	if (ev.unlimited) return { text: t("unlimitedNote", { owned: formatNumber(ev.owned) }), warning: false }
	if (ev.limitBoosted) return { text: t("cheaterNote", { owned: ev.owned, cap: ev.limit }), warning: ev.stock <= 0 }
	if (Number.isFinite(Number(variant.limitCount)) && Number(variant.limitCount) < 100000) {
		return { text: t("ownedLimit", { owned: ev.owned, limit: ev.limit }), warning: ev.stock <= 0 }
	}
	return { text: t("ownedCap", { owned: ev.owned, cap: ev.limit }), warning: ev.stock <= 0 }
}

function setQuantityButtonEnabled(el, enabled) {
	if (!el) return
	el.classList.toggle("focusable", !!enabled)
	el.classList.toggle("is-disabled", !enabled)
	el.setAttribute("aria-disabled", enabled ? "false" : "true")
}

// Update the live total and the enabled state of the quantity controls without
// rebuilding the dialog. Rebuilding would destroy the focused input while the
// player is typing, which also breaks numpad entry and text selection.
function syncQuantityControls(state, options = {}) {
	const m = state.modal
	if (!m) return
	const player = state.player
	const variant = m.variant
	const ev = evaluateVariant(state, variant)
	const maxQty = getMaxBuyable(state, variant)
	let qty = Math.floor(Number(m.qty))
	if (!Number.isFinite(qty) || qty < 0) qty = 0
	if (qty > maxQty) qty = maxQty
	m.qty = qty

	const input = m.buyHost.querySelector('[data-role="qtyInput"]')
	if (input) {
		const editable = maxQty > 0 && !state.purchasing
		if (options.updateInput || document.activeElement !== input) input.value = String(qty)
		input.disabled = !editable
		input.classList.toggle("is-disabled", !editable)
		input.setAttribute("aria-disabled", editable ? "false" : "true")
	}

	const total = ev.price * qty
	const poor = ev.price > 0 && currentCoins(player) < total
	const totalLabel = m.buyHost.querySelector(".as-total-label")
	const totalValue = m.buyHost.querySelector(".as-total-value")
	if (totalLabel) {
		totalLabel.textContent = poor ? t("coinsShort", { n: formatNumber(Math.max(0, total - currentCoins(player))) }) : t("total")
	}
	if (totalValue) {
		totalValue.classList.toggle("is-poor", poor)
		totalValue.innerHTML = `<img src="coin_icon_gray.png" alt="">${escapeHtml(formatNumber(total))}`
	}

	let buyLabel = t("buy")
	if (ev.stock <= 0) buyLabel = ev.reason === "noSlots" ? t("noSlots") : ev.reason === "ownedHigher" ? t("ownedHigher") : ev.reason === "restricted" ? t("buyBlocked") : t("soldOut")
	else if (maxQty <= 0) buyLabel = t("noFunds")
	else if (state.purchasing) buyLabel = t("bulkBlocked")

	const buy = m.buyHost.querySelector('[data-role="buy"]')
	if (buy) {
		buy.textContent = buyLabel
		setQuantityButtonEnabled(buy, ev.stock > 0 && maxQty > 0 && qty >= 1 && !state.purchasing)
	}
	setQuantityButtonEnabled(m.buyHost.querySelector('[data-role="qtyMinus"]'), qty > 1 && !state.purchasing)
	setQuantityButtonEnabled(m.buyHost.querySelector('[data-role="qtyPlus"]'), qty < maxQty && !state.purchasing)
	setQuantityButtonEnabled(m.buyHost.querySelector('[data-role="qtyMax"]'), maxQty > 1 && qty < maxQty && !state.purchasing)
}

function renderDetailControls(state, focusRoleName) {
	const m = state.modal
	if (!m) return
	const player = state.player
	const group = m.group
	const variant = m.variant
	const ev = evaluateVariant(state, variant)
	const maxQty = getMaxBuyable(state, variant)
	if (!m.qty || m.qty < 1) m.qty = 1
	if (maxQty > 0) m.qty = Math.min(m.qty, maxQty)
	const qty = m.qty
	const total = ev.price * qty
	const poor = ev.price > 0 && currentCoins(player) < total
	const note = noteFor(state, group, variant, ev)
	const color = tierColor(variant)
	const typeLabel = group.itemType === "Weapon" ? t("weapon") : t("item")

	let buyLabel = t("buy")
	if (ev.stock <= 0) buyLabel = ev.reason === "noSlots" ? t("noSlots") : ev.reason === "ownedHigher" ? t("ownedHigher") : ev.reason === "restricted" ? t("buyBlocked") : t("soldOut")
	else if (maxQty <= 0) buyLabel = t("noFunds")
	else if (state.purchasing) buyLabel = t("bulkBlocked")
	const stockText = ev.unlimited ? t("unlimited") : t("remaining", { n: ev.stock })

	m.buyHost.innerHTML = `
		<div class="as-detail-heading" style="--tier:${escapeHtml(color)}">
			<div class="as-detail-title">${escapeHtml(variant.GetItemDisplayName())}</div>
			<div class="as-detail-tags">${escapeHtml(typeLabel)} · ${escapeHtml(qualityName(variant))}</div>
		</div>
		<div class="as-quality-block">
			<div class="as-section-label"><span>${escapeHtml(t("quality"))}</span><span>${escapeHtml(t("selectQuality"))}</span></div>
			<div class="as-chips">${qualityChipsHtml(state, group, variant)}</div>
		</div>
		<div class="as-note${note.warning ? " is-warning" : ""}">${escapeHtml(note.text)}</div>
		<div class="as-qty-block">
			<div class="as-section-label"><span>${escapeHtml(t("quantity"))}</span><span>${escapeHtml(stockText)}</span></div>
			<div class="as-qty-row">
				<button type="button" class="as-qty-btn" data-role="qtyMinus" aria-label="Decrease">−</button>
				<input class="as-qty-input" data-role="qtyInput" type="text" inputmode="numeric" pattern="[0-9]*" maxlength="15" autocomplete="off" spellcheck="false" aria-label="${escapeHtml(t("quantity"))}" value="${escapeHtml(qty)}">
				<button type="button" class="as-qty-btn" data-role="qtyPlus" aria-label="Increase">+</button>
				<button type="button" class="as-qty-btn is-max" data-role="qtyMax">${escapeHtml(t("max"))}</button>
			</div>
		</div>
		<div class="as-buy-row">
			<div class="as-total">
				<span class="as-total-label">${poor ? escapeHtml(t("coinsShort", { n: formatNumber(Math.max(0, total - currentCoins(player))) })) : escapeHtml(t("total"))}</span>
				<span class="as-total-value${poor ? " is-poor" : ""}"><img src="coin_icon_gray.png" alt="">${formatNumber(total)}</span>
			</div>
			<button type="button" class="as-buy${ev.stock <= 0 || maxQty <= 0 || state.purchasing ? " is-disabled" : ""}" data-role="buy">${escapeHtml(buyLabel)}</button>
			<button type="button" class="as-back" data-role="back">${escapeHtml(t("back"))}</button>
		</div>
	`

	for (const chip of m.buyHost.querySelectorAll(".as-quality-chip")) {
		const evo = Number(chip.dataset.evo)
		const next = group.variants.find((candidate) => candidate.evolution === evo)
		if (!next) continue
		makeFocusable(state, chip, () => {
			if (state.purchasing) return
			state.selection.set(group.key, next.evolution)
			m.variant = next
			m.qty = 1
			updateModal(state, `tier:${next.evolution}`)
		})
	}

	const input = m.buyHost.querySelector('[data-role="qtyInput"]')
	if (input) {
		input.addEventListener("focus", () => {
			m.qtyBeforeEdit = m.qty
			beginTyping(state)
			input.select()
		})
		input.addEventListener("blur", () => {
			endTyping(state)
			if (state.modal !== m || !input.isConnected) return
			const nextMax = getMaxBuyable(state, m.variant)
			m.qty = nextMax > 0 ? Math.min(Math.max(0, Math.floor(Number(m.qty) || 0)), nextMax) : 0
			syncQuantityControls(state, { updateInput: true })
		})
		input.addEventListener("input", (event) => {
			event.stopPropagation()
			if (state.purchasing) return
			const nextMax = getMaxBuyable(state, m.variant)
			let digits = input.value.replace(/[^0-9]/g, "")
			digits = digits.replace(/^0+(?=\d)/, "")
			let next = digits ? Number(digits) : 0
			if (!Number.isFinite(next)) next = 0
			if (next > nextMax) next = nextMax
			m.qty = next
			if (digits === "") input.value = ""
			else if (input.value !== String(next)) input.value = String(next)
			syncQuantityControls(state)
		})
		input.addEventListener("keydown", (event) => {
			event.stopPropagation()
			if (event.key === "Enter") {
				event.preventDefault()
				const nextMax = getMaxBuyable(state, m.variant)
				m.qty = Math.min(Math.max(1, Number(m.qty) || 1), nextMax)
				syncQuantityControls(state, { updateInput: true })
				input.select()
			} else if (event.key === "Escape") {
				event.preventDefault()
				const nextMax = getMaxBuyable(state, m.variant)
				const previous = Number(m.qtyBeforeEdit)
				m.qty = nextMax > 0 ? Math.min(previous >= 1 ? previous : 1, nextMax) : 0
				syncQuantityControls(state, { updateInput: true })
				input.blur()
			}
		})
		input.addEventListener("keyup", (event) => event.stopPropagation())
	}

	const minus = m.buyHost.querySelector('[data-role="qtyMinus"]')
	if (minus) {
		makeFocusable(state, minus, () => {
			if (state.purchasing) return
			const nextMax = getMaxBuyable(state, m.variant)
			m.qty = Math.min(nextMax, Math.max(1, Math.floor(Number(m.qty) || 0) - 1))
			updateModal(state, "qtyMinus")
		})
	}

	const plus = m.buyHost.querySelector('[data-role="qtyPlus"]')
	if (plus) {
		makeFocusable(state, plus, () => {
			if (state.purchasing) return
			const nextMax = getMaxBuyable(state, m.variant)
			m.qty = Math.max(1, Math.min(nextMax, Math.floor(Number(m.qty) || 0) + 1))
			updateModal(state, "qtyPlus")
		})
	}

	const maxBtn = m.buyHost.querySelector('[data-role="qtyMax"]')
	if (maxBtn) {
		makeFocusable(state, maxBtn, () => {
			if (state.purchasing) return
			const nextMax = getMaxBuyable(state, m.variant)
			if (nextMax <= 0) return
			m.qty = nextMax
			updateModal(state, "qtyMax")
		})
	}

	const buy = m.buyHost.querySelector('[data-role="buy"]')
	if (buy) makeFocusable(state, buy, () => attemptPurchase(state, m.qty))

	const back = m.buyHost.querySelector('[data-role="back"]')
	if (back) makeFocusable(state, back, () => closeModal(state))

	syncQuantityControls(state, { updateInput: true })

	// Let the native spatial navigation pick from the freshly rebuilt controls.
	if (focusRoleName) focusModalRole(state, focusRoleName)
}

function focusModalRole(state, role) {
	const m = state.modal
	if (!m) return
	let el = null
	if (role?.startsWith("tier:")) {
		const evo = Number(role.slice(5))
		el = m.buyHost.querySelector(`.as-quality-chip[data-evo="${evo}"]`)
	}
	if (!el && role) el = m.buyHost.querySelector(`[data-role="${role}"]`)
	if (!el || !el.classList.contains("focusable")) {
		el =
			m.buyHost.querySelector('[data-role="buy"].focusable') ||
			m.buyHost.querySelector(".as-quality-chip.focusable.is-selected") ||
			m.buyHost.querySelector(".as-quality-chip.focusable") ||
			m.buyHost.querySelector('[data-role="back"].focusable') ||
			m.el.querySelector('[data-role="modalClose"].focusable')
	}
	if (el) focusElementLater(state, el)
}

function updateModal(state, focusRoleName) {
	const m = state.modal
	if (!m) return
	const player = state.player
	const variant = m.variant
	if (!m.tip) return

	try {
		variant.player = player
		m.tip.SetTooltipFromItem(variant, player, "allshop")
		m.tip.element.style.display = "flex"
		m.tip.element.style.visibility = "visible"
		if (m.tip.element.parentElement !== m.infoHost) m.infoHost.appendChild(m.tip.element)
	} catch (error) {
		warn("Tooltip failed", error)
		m.infoHost.innerHTML = `<div class="as-note is-warning">${escapeHtml(t("failed"))}: ${escapeHtml(error.message)}</div>`
	}

	m.el.style.setProperty("--tier", tierColor(variant))
	m.el.style.setProperty("--tier-dark", tierDark(variant))
	renderDetailControls(state, focusRoleName)
	renderGrid(state, { focusAfter: false })
	updateNarrow(state)
}

function openModal(state, group, variant) {
	const player = state.player
	if (state.modal) closeModal(state, { keepGridFocus: true })
	const chosen = variant || selectedVariant(state, group)
	state.selection.set(group.key, chosen.evolution)
	state.lastCardKey = group.key

	const host = state.el.querySelector(".as-modal-host")
	if (!host) return
	host.innerHTML = `
		<div class="as-modal" role="dialog" aria-modal="true" style="--tier:${escapeHtml(tierColor(chosen))};--tier-dark:${escapeHtml(tierDark(chosen))}">
			<div class="as-modal-head">
				<div class="as-modal-label">${escapeHtml(t("detailLabel"))}<span class="as-modal-subhint">${escapeHtml(t("rightClickBack"))}</span></div>
				<button type="button" class="as-icon-btn" data-role="modalClose" aria-label="${escapeHtml(t("close"))}">✕</button>
			</div>
			<div class="as-modal-body">
				<div class="as-detail-info"></div>
				<div class="as-detail-buy"></div>
			</div>
		</div>
	`
	const modalEl = host.querySelector(".as-modal")
	const infoHost = modalEl.querySelector(".as-detail-info")
	const buyHost = modalEl.querySelector(".as-detail-buy")
	const closeBtn = modalEl.querySelector('[data-role="modalClose"]')

	let tip = null
	try {
		const TooltipClass = player.tooltip.constructor
		tip = new TooltipClass(R, false)
		tip.element.style.display = "flex"
		tip.element.style.visibility = "visible"
		infoHost.appendChild(tip.element)
	} catch (error) {
		warn("Could not create native tooltip", error)
	}

	state.modal = {
		group,
		variant: chosen,
		qty: 1,
		el: modalEl,
		infoHost,
		buyHost,
		tip,
	}
	makeFocusable(state, closeBtn, () => closeModal(state))
	setNavigation(state, modalEl)
	updateModal(state, "buy")
}

function closeModal(state, options = {}) {
	if (!state.active || !state.modal) return
	if (state.purchasing) {
		showToast(state, t("bulkBlocked"), true)
		return
	}
	if (isTypingIn(state)) document.activeElement?.blur?.()
	endTyping(state)
	const tip = state.modal.tip
	if (tip?.element) tip.element.remove()
	state.modal = null
	const host = state.el.querySelector(".as-modal-host")
	if (host) host.innerHTML = ""
	// Native shop controls (inventory, sell/merge, Ready) must remain clickable
	// and reachable with the controller once the detail window is closed.
	setNavigation(state, state.shopRoot)
	renderGrid(state, { focusAfter: false })
	if (!options.keepGridFocus) {
		const target = findCard(state, state.lastCardKey) || state.el.querySelector(".as-card.focusable") || state.el.querySelector(".as-tab.focusable")
		if (target) focusElementLater(state, target)
	}
}

// ---------------------------------------------------------------------------
// Attribute filter, right-click back and vanilla-shop toggle
// ---------------------------------------------------------------------------

function installStatFilterListeners(state) {
	const containers = state.player?.stats?.statsContaiers || {}
	if (!state.statRowByKey) state.statRowByKey = new Map()
	if (!state.statHandlers) state.statHandlers = new Map()

	for (const [stat, data] of Object.entries(containers)) {
		const row = data?.statContainer
		if (!row) continue
		state.statRowByKey.set(stat, row)
		if (state.statHandlers.has(row)) continue

		const activate = (source, event) => {
			if (!state.active || state.collapsed) return
			if (source === "click") event?.preventDefault?.()
			event?.stopPropagation?.()
			const now = performance.now()
			// A mouse click produces both a native SpatialNavigation sn:pressed
			// event and a DOM click. Collapse that pair into one toggle.
			if (now - (state.statPressAt || 0) < 180) return
			state.statPressAt = now
			toggleStatFilter(state, stat)
		}
		const pressHandler = () => activate("press")
		const clickHandler = (event) => activate("click", event)
		row.addEventListener("sn:pressed", pressHandler)
		row.addEventListener("click", clickHandler)
		row.classList.add("as-stat-clickable")
		state.statHandlers.set(row, { pressHandler, clickHandler })
	}

	updateStatFilterVisuals(state)
}

function updateStatFilterVisuals(state) {
	if (!state.statRowByKey) return
	for (const [stat, row] of state.statRowByKey.entries()) {
		row.classList.toggle("as-stat-active", state.statFilter === stat)
	}
}

function toggleStatFilter(state, stat) {
	if (!state.active || state.collapsed) return
	if (state.modal) closeModal(state, { keepGridFocus: true })

	if (state.statFilter === stat) {
		state.statFilter = null
	} else {
		state.statFilter = stat
		state.tab = "all"
		state.query = ""
		if (state.searchInput) {
			state.searchInput.value = ""
			state.searchInput.blur()
		}
	}
	updateStatFilterVisuals(state)
	renderGrid(state, {
		focusAfter: true,
		preferKey: state.statFilter ? null : state.lastCardKey,
	})
}

function focusFirstNativeOffer(state) {
	let target = null
	if (R.singlePlayer) {
		const tooltips = state.shop.itemShopTooltips || []
		const visible = tooltips.find((tip) => tip.element?.style.visibility !== "hidden")
		target = visible?.element?.querySelector(".button_Buy") || visible?.element || null
	} else {
		const rows = state.shop.itemShopRows || []
		target = rows.find((row) => row.style.visibility !== "hidden" && row.style.display !== "none") || null
	}
	if (!target) target = state.reopenBtn
	if (target) {
		try {
			state.player.SN.focus(target)
		} catch (error) {
			warn("Could not focus native shop", error)
		}
	}
}

function collapseToNativeShop(state) {
	if (!state.active || state.collapsed) return
	if (state.purchasing) {
		showToast(state, t("bulkBlocked"), true)
		return
	}
	if (state.modal) closeModal(state, { keepGridFocus: true })
	state.statFilter = null
	updateStatFilterVisuals(state)
	if (state.searchInput) state.searchInput.blur()

	state.collapsed = true
	state.el.style.display = "none"
	state.shopRoot.classList.remove("as-active")

	if (!state.reopenBtn) {
		const reroll = state.shopRoot.querySelector("#rerollContainer")
		if (reroll) {
			const button = document.createElement("button")
			button.type = "button"
			button.className = "as-reopen-btn"
			button.textContent = t("reopenShop")
			button.title = t("reopenShopTitle")
			makeFocusable(state, button, () => expandCatalog(state))
			reroll.appendChild(button)
			state.reopenBtn = button
		}
	}

	try {
		// Hand control back to the game's own focus map (offers, inventory,
		// reroll, Ready) instead of the catalogue's.
		state.player.SpatialNavigation(state.shopRoot)
	} catch (error) {
		warn("Native shop navigation failed", error)
	}
	requestAnimationFrame(() => {
		if (state.active && state.collapsed) focusFirstNativeOffer(state)
	})
}

function expandCatalog(state) {
	if (!state.active || !state.collapsed) return
	if (state.reopenBtn) {
		state.reopenBtn.remove()
		state.reopenBtn = null
	}
	state.collapsed = false
	state.el.style.display = ""
	state.shopRoot.classList.add("as-active")
	setNavigation(state, state.shopRoot)
	renderGrid(state, { focusAfter: false })
	requestAnimationFrame(() => {
		if (!state.active || state.collapsed) return
		const target =
			findCard(state, state.lastCardKey) ||
			state.el.querySelector(".as-card.focusable") ||
			state.el.querySelector(".as-tab.focusable")
		if (target) focusElement(state, target)
	})
}

// ---------------------------------------------------------------------------
// Buying
// ---------------------------------------------------------------------------

function playFail(state) {
	try {
		R.audio.PlaySound("UI_ClickFailBuzzer", 0.5)
	} catch (_) {
		// ignore
	}
}

function applyPurchaseCharge(player, boughtCount, totalPrice) {
	player.AddCoins(-totalPrice)
	player.stats.Stat_Add("BoughtItems", boughtCount)
	player.stats.Stat_Add("BoughtItems_LastShop", boughtCount)
}

function recordPurchase(player, boughtCount, totalPrice) {
	applyPurchaseCharge(player, boughtCount, totalPrice)
	try {
		R.audio.PlaySound("UI_Buy")
	} catch (_) {
		// ignore
	}
	for (let i = 0; i < boughtCount; i++) {
		try {
			player.TriggerPlayerEvent("On_Shop_Buy")
		} catch (error) {
			warn("On_Shop_Buy handler failed", error)
		}
	}
	try {
		player.UpdateCoins()
	} catch (_) {
		// ignore
	}
	try {
		R.progress.CurrentRun_Save("Shop_Buy")
	} catch (error) {
		warn("Could not save purchase", error)
	}
}

function finalizeBulkPurchase(player, boughtCount) {
	try {
		R.audio.PlaySound("UI_Buy")
	} catch (_) {
		// ignore
	}
	// One transaction, one purchase event. Triggering it once per unit would
	// make multi-million purchases needlessly expensive (and would reroll the
	// native shop millions of times for Highroller).
	try {
		player.TriggerPlayerEvent("On_Shop_Buy")
	} catch (error) {
		warn("On_Shop_Buy handler failed", error)
	}
	try {
		player.UpdateCoins()
	} catch (_) {
		// ignore
	}
	try {
		R.progress.CurrentRun_Save("Shop_Buy")
	} catch (error) {
		warn("Could not save purchase", error)
	}
}

// Item.Apply() creates a "StatGained" point burst and sound for every unit.
// That is fine for a single purchase, but buying thousands at once would flood
// the renderer with effects. Suppress only the per-unit feedback while the
// native inventory still applies every unit's stats.
function withSuppressedStatFeedback(work) {
	const pointburst = R?.pointburst
	const audio = R?.audio
	const originalBurst = pointburst?.CreatePointBurst_Icon
	const originalSound = audio?.PlaySound
	let burstPatched = false
	let soundPatched = false
	try {
		if (pointburst && typeof originalBurst === "function") {
			pointburst.CreatePointBurst_Icon = () => {}
			burstPatched = true
		}
		if (audio && typeof originalSound === "function") {
			audio.PlaySound = function (name, ...args) {
				if (String(name).includes("StatGained")) return
				return originalSound.call(this, name, ...args)
			}
			soundPatched = true
		}
	} catch (error) {
		warn("Could not suppress bulk purchase feedback", error)
	}
	try {
		return work()
	} finally {
		if (burstPatched) {
			try {
				pointburst.CreatePointBurst_Icon = originalBurst
			} catch (_) {
				// ignore
			}
		}
		if (soundPatched) {
			try {
				audio.PlaySound = originalSound
			} catch (_) {
				// ignore
			}
		}
	}
}

function mountPurchaseShield() {
	const shield = document.createElement("div")
	shield.className = "as-purchase-shield"
	shield.setAttribute("aria-hidden", "true")
	document.body.appendChild(shield)
	return shield
}

// Almost every unlimited item consists only of unconditional additive stat
// effects. Those can be applied once with a multiplied value instead of calling
// Item.Apply() once per unit, which keeps huge purchases instant. Items with
// any other or capped effect fall back to the native per-unit path.
function canAggregateUnlimitedStatItem(variant) {
	const effects = variant?.effects
	if (variant?.noStack) return false
	if (!Array.isArray(effects) || effects.length === 0) return false
	return effects.every((effect) => {
		if (!effect || effect.constructor?.name !== "Effect_Stat") return false
		if (typeof effect.Stat !== "string" || typeof effect.PermaType !== "function") return false
		if (typeof effect.IsPermanentButGained !== "function") return false
		if (effect.GainMax) return false
		try {
			if (typeof effect.HasMaxGain === "function" && effect.HasMaxGain()) return false
		} catch (_) {
			return false
		}
		return Number.isFinite(Number(effect.Value))
	})
}

function applyAggregatedStatItem(player, stack, quantity) {
	for (const effect of stack.effects || []) {
		if (!effect || effect.constructor?.name !== "Effect_Stat" || effect.GainMax) {
			throw new Error("Unexpected effect in an aggregated purchase")
		}
		const value = Number(effect.Value)
		player.stats.Stat_Add(effect.Stat, value * quantity, effect.PermaType())
		if (value !== 0 && effect.IsPermanentButGained()) {
			effect.gained += value * quantity
			if (effect.effectSaveData) effect.effectSaveData.gained = effect.gained
		}
	}
}

// Unlimited items can be bought in very large quantities. Add them through the
// native inventory in adaptive chunks, yielding between chunks, so the shop
// stays responsive and the coins are charged for exactly what was added.
async function bulkPurchase(state, modal, variant, qty, unitPrice) {
	if (state.purchasing) return
	const player = state.player
	const inventory = player.inventory
	state.purchasing = true
	const shield = mountPurchaseShield()
	let bought = 0
	let chunkSize = AS_BULK_START_CHUNK
	let lastYieldAt = performance.now()
	const aggregate = canAggregateUnlimitedStatItem(variant)

	try {
		if (aggregate) {
			let stack = inventory.items.find((entry) => entry.nameEvo === variant.nameEvo && !entry.noStack)
			if (!stack) {
				const beforeCreate = itemInventoryCount(player, variant)
				inventory.AddItem(variant, 1, null, false)
				stack = inventory.items.find((entry) => entry.nameEvo === variant.nameEvo && !entry.noStack)
				const created = Math.max(0, itemInventoryCount(player, variant) - beforeCreate)
				if (stack) {
					bought = created
				} else if (created > 0) {
					bought = created
					applyPurchaseCharge(player, bought, unitPrice * bought)
				}
			}
			if (stack) {
				const remaining = qty - bought
				if (remaining > 0) {
					const index = inventory.items.indexOf(stack)
					if (index > -1) {
						inventory.items.splice(index, 1)
						inventory.items.splice(inventory.addItemOffset, 0, stack)
					}
					stack.quantity += remaining
					bought += remaining
					applyPurchaseCharge(player, bought, unitPrice * bought)
					applyAggregatedStatItem(player, stack, remaining)
				}
				if (bought > 0) {
					try {
						player.UpdateCoins()
					} catch (_) {
						// ignore
					}
					try {
						inventory.Refresh()
					} catch (error) {
						warn("Could not refresh inventory after bulk purchase", error)
					}
				}
			}
		}
		if (!aggregate || bought < qty) {
			if (state.active && state.modal === modal) {
				showToast(state, t("bulkPurchasing", { done: formatNumber(bought), total: formatNumber(qty) }))
			}
			while (bought < qty) {
				if (layoutName() !== "GAME") break
				const want = Math.min(chunkSize, qty - bought)
				const before = itemInventoryCount(player, variant)
				const startedAt = performance.now()
				let added = 0
				try {
					added = withSuppressedStatFeedback(() => {
						inventory.AddItem(variant, want, null, false)
						return Math.max(0, itemInventoryCount(player, variant) - before)
					})
				} catch (error) {
					warn("Bulk purchase chunk failed", error)
					break
				}
				if (added <= 0) break
				bought += added
				applyPurchaseCharge(player, added, unitPrice * added)
				try {
					player.UpdateCoins()
				} catch (_) {
					// ignore
				}

				// Grow the chunk while a single native AddItem call is cheap, and
				// shrink it when the game needs longer to apply the effects.
				const elapsed = performance.now() - startedAt
				if (elapsed < 4) chunkSize = Math.min(AS_BULK_MAX_CHUNK, chunkSize * 2)
				else if (elapsed > 14) chunkSize = Math.max(AS_BULK_MIN_CHUNK, Math.floor(chunkSize / 2))

				if (bought < qty) {
					if (state.active && state.modal === modal) {
						showToast(state, t("bulkPurchasing", { done: formatNumber(bought), total: formatNumber(qty) }))
					}
					if (performance.now() - lastYieldAt >= AS_BULK_FRAME_BUDGET_MS) {
						await sleep(0)
						lastYieldAt = performance.now()
					}
				}
			}
		}
	} catch (error) {
		warn("Bulk purchase stopped unexpectedly", error)
	} finally {
		state.purchasing = false
		try {
			shield.remove()
		} catch (_) {
			// ignore
		}
	}

	if (bought > 0) finalizeBulkPurchase(player, bought)
	if (!state.active) return
	if (bought <= 0) {
		playFail(state)
		showToast(state, t("failed"), true)
		if (state.modal === modal) updateModal(state, "buy")
		return
	}

	const displayName = variant.GetItemDisplayName()
	showToast(state, t("success", { name: displayName, qty: formatNumber(bought) }))
	if (state.modal === modal) {
		modal.qty = 1
		updateModal(state, "buy")
	} else {
		renderGrid(state, { focusAfter: false })
	}
}

function atomicallyBuy(player, variant, qty, price) {
	const isWeapon = variant.itemType === "Weapon"
	const inventory = isWeapon ? player.inventoryWeps : player.inventory
	let bought = 0

	if (isWeapon) {
		for (let i = 0; i < qty; i++) {
			const ok = inventory.AddItem(variant, 1, null, false)
			if (!ok) break
			bought += 1
		}
	} else if (variant.upgradable) {
		const ok = inventory.AddItem(variant, 1, null, false)
		bought = ok ? 1 : 0
	} else {
		const before = itemInventoryCount(player, variant)
		const ok = inventory.AddItem(variant, qty, null, false)
		const after = itemInventoryCount(player, variant)
		bought = Math.max(0, after - before)
		if (bought === 0 && ok) bought = 0
	}

	if (bought <= 0) return 0
	recordPurchase(player, bought, price * bought)
	return bought
}

function attemptPurchase(state, requestedQty) {
	const m = state.modal
	if (!m) return
	if (state.purchasing) {
		showToast(state, t("bulkBlocked"), true)
		return
	}
	const player = state.player
	const variant = m.variant
	const ev = evaluateVariant(state, variant)
	const maxQty = getMaxBuyable(state, variant)
	const requested = Math.floor(Number(requestedQty))

	if (ev.stock <= 0 || maxQty <= 0) {
		playFail(state)
		showToast(state, ev.stock <= 0 ? t("soldOut") : t("noFunds"), true)
		updateModal(state, "buy")
		return
	}
	if (!Number.isFinite(requested) || requested < 1) {
		playFail(state)
		showToast(state, t("buyBlocked"), true)
		return
	}
	const qty = Math.min(requested, maxQty)
	const total = ev.price * qty
	if (currentCoins(player) < total) {
		playFail(state)
		showToast(state, t("noFunds"), true)
		updateModal(state, "buy")
		return
	}

	if (ev.unlimited && qty >= AS_BULK_THRESHOLD) {
		bulkPurchase(state, m, variant, qty, ev.price).catch((error) => {
			warn("Bulk purchase threw", error)
			showFatal("Purchase failed: " + error.message)
		})
		return
	}

	let bought = 0
	try {
		bought = atomicallyBuy(player, variant, qty, ev.price)
	} catch (error) {
		warn("Purchase threw", error)
		showFatal("Purchase failed: " + error.message)
	}

	if (bought <= 0) {
		playFail(state)
		showToast(state, t("failed"), true)
		updateModal(state, "buy")
		return
	}

	const displayName = variant.GetItemDisplayName()
	if (String(variant.name).includes("Cheater") && hasCheatUnique(player)) {
		m.qty = 1
		closeModal(state)
		showToast(state, t("cheaterActivated"))
		return
	}
	showToast(state, bought === 1 && ev.upgrade ? t("successUpgrade", { name: displayName }) : t("success", { name: displayName, qty: formatNumber(bought) }))
	m.qty = 1
	updateModal(state, "buy")
}

// ---------------------------------------------------------------------------
// State lifecycle
// ---------------------------------------------------------------------------

function buildToolbar(state) {
	const el = state.el
	el.innerHTML = `
		<div class="as-toolbar">
			<div class="as-tabs" role="tablist">
				<button type="button" class="as-tab is-active" data-tab="all" role="tab">${escapeHtml(t("all"))}</button>
				<button type="button" class="as-tab" data-tab="weapon" role="tab">${escapeHtml(t("attacks"))}</button>
				<button type="button" class="as-tab" data-tab="item" role="tab">${escapeHtml(t("items"))}</button>
			</div>
			<label class="as-search-wrap">
				<svg class="as-search-icon" viewBox="0 0 24 24" fill="none" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6.5" stroke="currentColor" stroke-width="2.2"/><path d="M15.5 15.5L21 21" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/></svg>
				<input class="as-search" type="text" spellcheck="false" autocomplete="off" aria-label="${escapeHtml(t("search"))}" placeholder="${escapeHtml(t("search"))}">
			</label>
			<span class="as-count"></span>
			<button type="button" class="as-hide-unavailable" data-role="hideUnavailable" aria-pressed="false" title="${escapeHtml(t("hideUnavailableTitle"))}">${escapeHtml(t("hideUnavailable"))}</button>
			<button type="button" class="as-close-shop" data-role="closeShop" title="${escapeHtml(t("closeShopTitle"))}">${escapeHtml(t("closeShop"))}</button>
			<button type="button" class="as-ready" data-role="ready">${escapeHtml(R.singlePlayer ? t("ready") : R.player.shop.validate ? t("cancelReady") : t("readyTeam"))}</button>
		</div>
		<div class="as-grid" role="list"></div>
		<div class="as-hint">${escapeHtml(t("hint"))}</div>
		<div class="as-toast" role="status"></div>
		<div class="as-modal-host"></div>
	`

	const search = el.querySelector(".as-search")
	state.searchInput = search
	search.addEventListener("input", () => {
		state.query = search.value || ""
		renderGrid(state, { focusAfter: false })
	})
	search.addEventListener("keydown", (event) => {
		event.stopPropagation()
		if (event.key === "Escape") {
			event.preventDefault()
			search.value = ""
			state.query = ""
			search.blur()
			renderGrid(state, { focusAfter: true })
		} else if (event.key === "Enter") {
			event.preventDefault()
			search.blur()
			renderGrid(state, { focusAfter: true })
		}
	})
	search.addEventListener("keyup", (event) => event.stopPropagation())
	search.addEventListener("focus", () => {
		beginTyping(state)
	})
	search.addEventListener("blur", () => {
		endTyping(state)
	})

	for (const button of el.querySelectorAll(".as-tab")) {
		makeFocusable(state, button, () => {
			state.tab = button.dataset.tab
			updateToolbar(state)
			renderGrid(state, { focusAfter: true })
		})
	}

	const ready = el.querySelector(".as-ready")
	makeFocusable(state, ready, () => {
		if (state.purchasing) return
		const player = state.player
		const shop = state.shop
		if (R.singlePlayer) {
			shop.ExitShop()
		} else {
			shop.ValidateOverlay(!shop.validate)
			updateToolbar(state)
		}
	})

	const hideButton = el.querySelector(".as-hide-unavailable")
	const toggleHideUnavailable = () => {
		if (!state.active || state.collapsed || state.purchasing) return
		const now = performance.now()
		// Collapse the native sn:pressed event and the DOM click of one mouse
		// press into a single toggle so the switch cannot flip twice.
		if (now - (state.hidePressAt || 0) < 180) return
		state.hidePressAt = now
		setHideUnavailablePreference(!state.hideUnavailable)
		for (const candidate of states.values()) {
			if (!candidate.active) continue
			candidate.hideUnavailable = getHideUnavailablePreference()
			updateToolbar(candidate)
			renderGrid(candidate, { focusAfter: false })
		}
		focusElement(state, hideButton)
	}
	makeFocusable(state, hideButton, toggleHideUnavailable)
	hideButton.addEventListener("click", (event) => {
		event.preventDefault()
		event.stopPropagation()
		toggleHideUnavailable()
	})

	const closeShop = el.querySelector(".as-close-shop")
	makeFocusable(state, closeShop, () => collapseToNativeShop(state))
	// Some mouse routes deliver only a DOM click here; collapseToNativeShop is
	// idempotent, so this also safely covers the native sn:pressed route.
	closeShop.addEventListener("click", (event) => {
		event.preventDefault()
		event.stopPropagation()
		if (state.active && !state.collapsed) collapseToNativeShop(state)
	})
}

function createState(player) {
	const shop = player?.shop
	if (!shop || !player.enabled) return null
	const shopRoot = shop.element
	if (!shopRoot) return null
	const itemsEl = shopRoot.querySelector("#shopItems")
	if (!itemsEl) return null

	ensureCatalogPatches(player)

	const old = itemsEl.querySelector(".as-catalog")
	if (old) old.remove()
	shopRoot.classList.add("as-active")
	const el = document.createElement("div")
	el.className = "as-catalog"
	el.dataset.player = String(player.playerIndex)
	itemsEl.appendChild(el)

	const state = {
		active: true,
		player,
		shop,
		shopRoot,
		itemsEl,
		el,
		groups: null,
		visibleGroups: [],
		selection: new Map(),
		tab: "all",
		query: "",
		lastCardKey: null,
		modal: null,
		typing: false,
		toastTimer: null,
		navContainer: null,
		statFilter: null,
		statPressAt: 0,
		statHandlers: new Map(),
		statRowByKey: new Map(),
		hideUnavailable: getHideUnavailablePreference(),
		hidePressAt: 0,
		purchasing: false,
		collapsed: false,
		reopenBtn: null,
		contextHandler: null,
	}
	states.set(player, state)
	buildToolbar(state)

	try {
		state.groups = buildCatalogue(state)
	} catch (error) {
		showFatal("Could not build catalogue: " + error.message)
		warn(error)
		state.groups = []
		el.insertAdjacentHTML("beforeend", `<div class="as-error-box">${escapeHtml(t("failed"))}: ${escapeHtml(error.message)}</div>`)
	}

	ensureCatalogPatches(player)
	state.contextHandler = (event) => {
		if (!state.active || !state.modal) return
		event.preventDefault()
		event.stopPropagation()
		closeModal(state)
	}
	shopRoot.addEventListener("contextmenu", state.contextHandler, true)
	installStatFilterListeners(state)
	setNavigation(state, shopRoot)
	renderGrid(state, { focusAfter: false })
	updateNarrow(state)

	requestAnimationFrame(() => {
		if (!state.active) return
		const target = findCard(state, state.lastCardKey) || el.querySelector(".as-card.focusable") || el.querySelector(".as-tab.focusable")
		if (target) focusElement(state, target)
	})
	return state
}

function destroyState(player) {
	const state = states.get(player)
	if (!state) return
	state.active = false
	clearTimeout(state.toastTimer)
	try {
		if (state.modal?.tip?.element) state.modal.tip.element.remove()
		if (state.contextHandler) state.shopRoot?.removeEventListener("contextmenu", state.contextHandler, true)
		if (state.statHandlers) {
			for (const [row, handlers] of state.statHandlers.entries()) {
				row.removeEventListener("sn:pressed", handlers.pressHandler)
				row.removeEventListener("click", handlers.clickHandler)
				row.classList.remove("as-stat-clickable", "as-stat-active")
			}
		}
		if (state.reopenBtn) state.reopenBtn.remove()
		state.el?.remove()
		state.shopRoot?.classList.remove("as-active")
		if (isTypingIn(state)) state.searchInput?.blur()
		player.UI_Move_Ignore = state.previousMoveIgnore ?? false
		player.SN?.set({ navigableFilter: null })
	} catch (error) {
		warn("Cleanup failed", error)
	}
	states.delete(player)
}

function shopMenuIsOpen() {
	if (!R || layoutName() !== "GAME") return false
	try {
		const name = R.menu?.CurMenuName?.()
		return name === "shopMenu" || name === "shopMenu_Multi"
	} catch (_) {
		return false
	}
}

function scan() {
	try {
		if (!R?.players || !R?.menu) return
		if (!saveQueueInstalled) installSaveQueue()
		const open = shopMenuIsOpen()
		for (const player of R.players) {
			const existing = states.get(player)
			const enabled = !!(player?.enabled && R.playersEnabled?.has?.(player))
			if (open && enabled && !existing) {
				try {
					createState(player)
				} catch (error) {
					showFatal("Could not open All Shop: " + error.message)
					warn(error)
				}
			} else if (existing && (!open || !enabled)) {
				destroyState(player)
			} else if (existing && open && !existing.el?.isConnected) {
				destroyState(player)
			} else if (existing && !R.singlePlayer) {
				// Keep the Ready label in sync if the native Ready button was used.
				const ready = existing.el?.querySelector(".as-ready")
				if (ready) {
					const isReady = !!existing.shop.validate
					const text = isReady ? t("cancelReady") : t("readyTeam")
					if (ready.textContent !== text) {
						ready.textContent = text
						ready.classList.toggle("is-ready", isReady)
					}
				}
			}
		}
	} catch (error) {
		showFatal("All Shop scan failed: " + error.message)
		warn(error)
	}
}

async function start() {
	for (let i = 0; i < 600; i++) {
		if (globalThis.runtime && globalThis.runtime.dataManager?.dataIsLoaded) break
		await sleep(100)
	}
	R = globalThis.runtime
	if (!R) {
		showFatal("Game runtime was not found.")
		return
	}
	if (!R.players || !R.menu) {
		showFatal("Unsupported game build: runtime.menu is missing.")
		return
	}
	U = globalThis.Utils
	if (!U) {
		showFatal("Unsupported game build: Utils is missing.")
		return
	}
	T = chooseStrings()
	installStyles()
	patchMenuBack()
	installEscapeGuard()
	try {
		Object.defineProperty(R, "__noobsAllShop", {
			configurable: true,
			value: {
				version: AS_VERSION,
				get states() {
					return [...states.values()]
				},
			},
		})
	} catch (_) {
		// ignore
	}
	installSaveQueue()
	log("loaded", AS_VERSION, "game", R.root?.version || "unknown", "lang", R.settings?.Language || R.translation?.currentLang || "?")
	clearInterval(scanTimer)
	scanTimer = setInterval(scan, 160)
	scan()
}

start().catch((error) => {
	showFatal("Startup failed: " + (error?.stack || error?.message || error))
})
