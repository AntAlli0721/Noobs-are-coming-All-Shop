/*NoobsAllShop*/
// Runs in Electron's main process, where the mod files can be read even though
// the game's renderer is sandboxed. The game's own preload is left untouched.
;(function () {
	const fs = require("fs")
	const path = require("path")
	const electron = require("electron")
	const root = path.join(process.resourcesPath, "mods", "noobs-allshop")
	const logError = (...parts) => {
		try {
			fs.appendFileSync(path.join(root, "error.log"), new Date().toISOString() + " " + parts.join(" ") + "\n")
		} catch (_) {
			// Diagnostics must never break the game.
		}
	}
	try {
		const js = fs.readFileSync(path.join(root, "main.js"), "utf8")
		const css = fs.readFileSync(path.join(root, "style.css"), "utf8")
		const payload =
			"globalThis.__noobsAllShopCss=" +
			JSON.stringify(css) +
			";(function(){'use strict';" +
			js +
			"\n})();"
		electron.app.on("browser-window-created", (_event, win) => {
			win.webContents.on("did-finish-load", () => {
				win.webContents.executeJavaScript(payload).catch((error) => logError("inject", (error && error.stack) || error))
			})
		})
	} catch (error) {
		logError("loader", (error && error.stack) || error)
	}
})()
