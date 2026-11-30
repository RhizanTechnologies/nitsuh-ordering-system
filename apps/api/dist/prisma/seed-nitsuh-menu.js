"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const seed_real_menu_1 = require("./seed-real-menu");
(0, seed_real_menu_1.seedRealMenu)()
    .then(() => {
    console.log('✅ Nitsuh real menu seed completed.');
    process.exit(0);
})
    .catch((err) => {
    console.error('❌ Error during Nitsuh real menu seed:', err);
    process.exit(1);
});
//# sourceMappingURL=seed-nitsuh-menu.js.map