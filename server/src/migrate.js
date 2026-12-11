/* =====================================================================
 *  Server bootstrap / migration / seed
 *  Safe to run multiple times.
 * ===================================================================== */
import "dotenv/config";
import { db, DB_FILE } from "./lib/core.js";
import { hashPassword } from "./routes/auth.js";

const now = () => new Date().toISOString().slice(0, 19).replace("T", " ");

function seedBase() {
  const tx = db.transaction(() => {
    const company = db.prepare("SELECT COUNT(*) AS n FROM company").get().n;
    if (!company) {
      db.prepare(`INSERT INTO company (id,name_ar,name_en,tagline_ar,tagline_en,vat_number,cr_number,address_ar,address_en,phone,email,currency,vat_rate,fiscal_start)
        VALUES (1,?,?,?,?,?,?,?,?,?,?,?,0.15,'01-01')`).run(
        process.env.COMPANY_NAME_AR || "جلوبال ستور",
        process.env.COMPANY_NAME_EN || "Global Store",
        "جملة وتجزئة وصيانة",
        "Wholesale, retail & repair",
        process.env.COMPANY_VAT || "",
        process.env.COMPANY_CR || "",
        process.env.COMPANY_ADDRESS_AR || "",
        process.env.COMPANY_ADDRESS_EN || "",
        process.env.COMPANY_PHONE || "",
        process.env.COMPANY_EMAIL || "info@globalstore.local",
        process.env.COMPANY_CURRENCY || "YER",
      );
    }

    const perms = [
      ["store.view","store","عرض المتجر","Browse storefront"],
      ["store.manage","store","إدارة المتجر والطلبات","Manage store & orders"],
      ["accounting.view","accounting","عرض المحاسبة","View accounting"],
      ["accounting.post","accounting","ترحيل قيود","Post journal entries"],
      ["accounting.chart","accounting","دليل الحسابات","Chart of accounts"],
      ["accounting.years","accounting","السنوات المالية","Fiscal year control"],
      ["admin.dashboard","admin","لوحة التحكم","Admin dashboard"],
      ["admin.inventory.view","admin","عرض المخزون","View inventory"],
      ["admin.inventory.write","admin","تعديل المخزون","Adjust inventory"],
      ["admin.partners.view","admin","عرض العملاء والموردين","View partners"],
      ["admin.partners.write","admin","إدارة العملاء والموردين","Edit partners"],
      ["admin.purchases.view","admin","عرض المشتريات","View purchases"],
      ["admin.purchases.write","admin","إدارة المشتريات","Create purchases"],
      ["admin.employees.view","admin","عرض الموظفين","View employees"],
      ["admin.employees.write","admin","إدارة الموظفين","Manage employees"],
      ["repairs.view","admin","عرض الصيانة","View repair tickets"],
      ["repairs.write","admin","إدارة الصيانة","Manage repairs"],
      ["reports.view","accounting","التقارير","Reports"],
      ["ai.use","admin","المساعد الذكي","AI assistant"],
    ];
    const insPerm = db.prepare(`INSERT OR IGNORE INTO permissions (code,module,label_ar,label_en) VALUES (?,?,?,?)`);
    for (const p of perms) insPerm.run(...p);

    const roleMap = {
      admin: ["*"],
      accountant: ["accounting.view","accounting.post","accounting.chart","accounting.years","admin.partners.view","admin.purchases.view","admin.purchases.write","store.view","repairs.view","reports.view"],
      manager: ["accounting.view","accounting.chart","admin.dashboard","admin.inventory.view","admin.inventory.write","admin.partners.view","admin.partners.write","admin.purchases.view","admin.purchases.write","admin.employees.view","admin.employees.write","repairs.view","repairs.write","store.view","reports.view","ai.use"],
      technician: ["repairs.view","repairs.write","admin.inventory.view","store.view"],
      sales: ["store.manage","admin.partners.view","admin.partners.write","repairs.view","repairs.write","ai.use"],
      viewer: ["store.view","accounting.view","reports.view"],
    };
    const delRp = db.prepare("DELETE FROM role_permissions WHERE role=?");
    const insRp = db.prepare("INSERT OR IGNORE INTO role_permissions (role,permission_code) VALUES (?,?)");
    for (const [role, codes] of Object.entries(roleMap)) {
      delRp.run(role);
      const list = codes.includes("*") ? perms.map((p) => p[0]) : codes;
      for (const c of list) insRp.run(role, c);
    }

    if (!db.prepare("SELECT COUNT(*) AS n FROM branches").get().n) {
      const ins = db.prepare("INSERT INTO branches (code,name_ar,name_en,kind,city,phone,address,is_active) VALUES (?,?,?,?,?,?,?,1)");
      ins.run("MAIN","الفرع الرئيسي","Main Branch","retail","",process.env.COMPANY_PHONE||"","");
      ins.run("REPAIR","مركز الصيانة","Service Center","repair","",process.env.COMPANY_PHONE||"","");
      ins.run("WH","المستودع","Warehouse","wholesale","",process.env.COMPANY_PHONE||"","");
    }
    if (!db.prepare("SELECT COUNT(*) AS n FROM warehouses").get().n) {
      const ins = db.prepare("INSERT INTO warehouses (code,name_ar,name_en,kind,location,is_active) VALUES (?,?,?,?,?,1)");
      ins.run("WH-MAIN","المستودع الرئيسي","Main Warehouse","main","");
      ins.run("WH-RET","مخزون المعرض","Retail Stock","branch","");
    }

    if (!db.prepare("SELECT COUNT(*) AS n FROM accounts").get().n) {
      const accounts = [
        ["1000","الأصول","Assets","asset","current",null,0,0],["1100","الصندوق","Cash on Hand","asset","current","1000",1,0],["1110","البنك","Bank","asset","current","1000",1,0],["1120","بوابة الدفع","Payment Gateway","asset","current","1000",1,0],
        ["1200","الذمم المدينة","Accounts Receivable","asset","current","1000",1,0],["1300","مخزون أجهزة","Inventory - Devices","asset","current","1000",1,0],["1310","مخزون إكسسوارات","Inventory - Accessories","asset","current","1000",1,0],["1320","مخزون قطع غيار","Inventory - Parts","asset","current","1000",1,0],
        ["1410","معدات","Equipment","asset","noncurrent","1000",1,0],["1490","مجمع الإهلاك","Accumulated Depreciation","asset","contra","1000",1,0],
        ["2000","الالتزامات","Liabilities","liability","current",null,0,0],["2100","الذمم الدائنة","Accounts Payable","liability","current","2000",1,0],["2200","ضريبة مخرجات","VAT Payable","liability","current","2000",1,0],["2210","ضريبة مدخلات","VAT Receivable","liability","contra","2000",1,0],["2300","رواتب مستحقة","Accrued Salaries","liability","current","2000",1,0],
        ["3000","حقوق الملكية","Equity","equity","capital",null,0,0],["3100","رأس المال","Capital","equity","capital","3000",1,0],["3200","مسحوبات","Drawings","equity","contra","3000",1,0],["3300","أرباح مبقاة","Retained Earnings","equity","retained","3000",1,0],
        ["4000","الإيرادات","Revenue","revenue","sales",null,0,0],["4100","مبيعات جملة","Wholesale Sales","revenue","sales","4000",1,0],["4200","مبيعات تجزئة","Retail Sales","revenue","sales","4000",1,0],["4300","مردودات مبيعات","Sales Returns","revenue","contra","4000",1,0],["4400","إيراد صيانة","Repair Revenue","revenue","service","4000",1,0],["4900","إيرادات أخرى","Other Income","revenue","other","4000",1,0],
        ["5000","تكلفة البضاعة","Cost of Goods Sold","expense","cogs",null,0,0],["5100","تكلفة مبيعات","COGS - Products","expense","cogs","5000",1,0],["5200","تكلفة قطع غيار","COGS - Parts","expense","cogs","5000",1,0],
        ["6000","مصروفات تشغيلية","Operating Expenses","expense","opex",null,0,0],["6100","إيجار","Rent","expense","opex","6000",1,0],["6110","رواتب","Salaries","expense","opex","6000",1,0],["6120","كهرباء ومياه","Utilities","expense","opex","6000",1,0],["6130","اتصالات","Telecom","expense","opex","6000",1,0],["6140","تسويق","Marketing","expense","opex","6000",1,0],["6150","شحن","Shipping","expense","opex","6000",1,0],["6160","مستلزمات ورشة","Workshop Supplies","expense","opex","6000",1,0],["6170","مصروفات عامة","General Expenses","expense","opex","6000",1,0],
        ["7000","مصروفات أخرى","Other Expenses","expense","other",null,0,0],
      ];
      const ins = db.prepare(`INSERT OR IGNORE INTO accounts (code,name_ar,name_en,type,subtype,parent_code,is_postable,opening,is_system) VALUES (?,?,?,?,?,?,?,?,1)`);
      for (const a of accounts) ins.run(...a);
    }

    const y = new Date().getFullYear();
    if (!db.prepare("SELECT COUNT(*) AS n FROM fiscal_years").get().n) {
      db.prepare("INSERT INTO fiscal_years (name,start,end,status) VALUES (?,?,?,'open')").run(String(y), `${y}-01-01`, `${y}-12-31`);
    }

    const userCount = db.prepare("SELECT COUNT(*) AS n FROM users").get().n;
    if (!userCount) {
      const password = process.env.ADMIN_PASSWORD;
      if (!password) {
        console.log("[seed] No users exist. Set ADMIN_PASSWORD env to create the initial admin user.");
      } else {
        const username = process.env.ADMIN_USERNAME || "admin";
        const fullName = process.env.ADMIN_NAME || "Administrator";
        const email = process.env.ADMIN_EMAIL || "admin@globalstore.local";
        const { hash, salt } = hashPassword(password);
        db.prepare(`INSERT INTO users (username,full_name,email,role,branch_id,pass_hash,pass_salt,status,created_at)
          VALUES (?,?,?,?,1,?,?,'active',datetime('now'))`).run(username, fullName, email, "admin", hash, salt);
        console.log(`[seed] Admin user created: ${username}`);
      }
    }

    db.prepare("INSERT OR IGNORE INTO app_meta (key,value) VALUES ('schema_version','1')").run();
    db.prepare("INSERT OR REPLACE INTO app_meta (key,value) VALUES ('bootstrapped_at',?)").run(now());
  });
  tx();
}

seedBase();
console.log(`[migrate] OK db=${DB_FILE} users=${db.prepare('SELECT COUNT(*) AS n FROM users').get().n} products=${db.prepare('SELECT COUNT(*) AS n FROM products').get().n}`);
