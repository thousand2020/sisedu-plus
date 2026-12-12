{
					globalThis.__sveltekit_lg2r0f = {
						base: "/games/delcard",
						assets: "/games/delcard"
					};

					const element = document.currentScript.parentElement;

					Promise.all([
						import("/games/delcard/_app/immutable/entry/start.BNbv0Nxq.js"),
						import("/games/delcard/_app/immutable/entry/app.J-PRxbdz.js")
					]).then(([kit, app]) => {
						kit.start(app, element);
					});
				}
