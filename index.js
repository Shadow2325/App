// server/index.ts
import express2 from "express";

// server/routes.ts
import { createServer } from "http";

// server/storage.ts
import { randomUUID } from "crypto";
var MemStorage = class {
  categories = /* @__PURE__ */ new Map();
  subcategories = /* @__PURE__ */ new Map();
  stockMovements = /* @__PURE__ */ new Map();
  constructor() {
    this.initializeData();
  }
  initializeData() {
  }
  async getCategories() {
    return Array.from(this.categories.values()).sort((a, b) => a.name.localeCompare(b.name));
  }
  async getCategoriesWithSubcategories() {
    const categories2 = await this.getCategories();
    const result = [];
    for (const category of categories2) {
      const subcategories2 = Array.from(this.subcategories.values()).filter((sub) => sub.categoryId === category.id);
      const totalStock = subcategories2.reduce((sum, sub) => sum + sub.quantity, 0);
      const lowStockCount = subcategories2.filter((sub) => sub.quantity <= sub.minThreshold).length;
      result.push({
        ...category,
        subcategories: subcategories2,
        totalStock,
        lowStockCount
      });
    }
    return result;
  }
  async getCategory(id) {
    return this.categories.get(id);
  }
  async createCategory(category) {
    const id = randomUUID();
    const newCategory = {
      id,
      name: category.name,
      createdAt: /* @__PURE__ */ new Date()
    };
    this.categories.set(id, newCategory);
    return newCategory;
  }
  async updateCategory(id, category) {
    const existing = this.categories.get(id);
    if (!existing) return void 0;
    const updated = { ...existing, ...category };
    this.categories.set(id, updated);
    return updated;
  }
  async deleteCategory(id) {
    return this.categories.delete(id);
  }
  async getSubcategories(categoryId) {
    let subcategories2 = Array.from(this.subcategories.values());
    if (categoryId) {
      subcategories2 = subcategories2.filter((s) => s.categoryId === categoryId);
    }
    const result = [];
    for (const sub of subcategories2) {
      const category = this.categories.get(sub.categoryId);
      if (category) {
        result.push({
          ...sub,
          category,
          isLowStock: sub.quantity <= sub.minThreshold
        });
      }
    }
    return result.sort((a, b) => a.category.name.localeCompare(b.category.name) || a.name.localeCompare(b.name));
  }
  async getSubcategory(id) {
    const sub = this.subcategories.get(id);
    if (!sub) return void 0;
    const category = this.categories.get(sub.categoryId);
    if (!category) return void 0;
    return {
      ...sub,
      category,
      isLowStock: sub.quantity <= sub.minThreshold
    };
  }
  async createSubcategory(subcategory) {
    const id = randomUUID();
    const newSubcategory = {
      id,
      categoryId: subcategory.categoryId || null,
      name: subcategory.name,
      quantity: subcategory.quantity || 0,
      minThreshold: subcategory.minThreshold || 10,
      price: subcategory.price || null,
      lastUpdated: /* @__PURE__ */ new Date()
    };
    this.subcategories.set(id, newSubcategory);
    return newSubcategory;
  }
  async updateSubcategory(id, subcategory) {
    const existing = this.subcategories.get(id);
    if (!existing) return void 0;
    const updated = {
      ...existing,
      ...subcategory,
      lastUpdated: /* @__PURE__ */ new Date()
    };
    this.subcategories.set(id, updated);
    return updated;
  }
  async deleteSubcategory(id) {
    return this.subcategories.delete(id);
  }
  async adjustStock(adjustment) {
    const item = this.subcategories.get(adjustment.subcategoryId);
    if (!item) return { success: false, newQuantity: 0 };
    let newQuantity = item.quantity;
    if (adjustment.movementType === "ADD") {
      newQuantity += adjustment.quantity;
    } else {
      newQuantity = Math.max(0, newQuantity - adjustment.quantity);
    }
    const updated = {
      ...item,
      quantity: newQuantity,
      lastUpdated: /* @__PURE__ */ new Date()
    };
    this.subcategories.set(adjustment.subcategoryId, updated);
    const movementId = randomUUID();
    const movement = {
      id: movementId,
      subcategoryId: adjustment.subcategoryId,
      movementType: adjustment.movementType,
      quantity: adjustment.quantity,
      reason: adjustment.reason || null,
      createdAt: /* @__PURE__ */ new Date()
    };
    this.stockMovements.set(movementId, movement);
    return { success: true, newQuantity };
  }
  async getStockMovements(subcategoryId) {
    let movements = Array.from(this.stockMovements.values());
    if (subcategoryId) {
      movements = movements.filter((m) => m.subcategoryId === subcategoryId);
    }
    return movements.sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
  }
  async createStockMovement(movement) {
    const id = randomUUID();
    const newMovement = {
      id,
      subcategoryId: movement.subcategoryId || null,
      movementType: movement.movementType,
      quantity: movement.quantity,
      reason: movement.reason || null,
      createdAt: /* @__PURE__ */ new Date()
    };
    this.stockMovements.set(id, newMovement);
    return newMovement;
  }
  async getDashboardStats() {
    const subcategories2 = Array.from(this.subcategories.values());
    const totalItems = subcategories2.reduce((sum, item) => sum + (item.quantity || 0), 0);
    const lowStockItems = subcategories2.filter((item) => (item.quantity || 0) <= (item.minThreshold || 10)).length;
    const totalValue = subcategories2.reduce((sum, item) => {
      const quantity = item.quantity || 0;
      const price = parseFloat(item.price || "0") || 0;
      return sum + quantity * price;
    }, 0);
    const totalCategories = this.categories.size;
    const recentMovements = (await this.getStockMovements()).slice(0, 5);
    const recentActivities = [];
    for (const movement of recentMovements) {
      if (movement.subcategoryId) {
        const subcategory = await this.getSubcategory(movement.subcategoryId);
        if (subcategory) {
          const category = this.categories.get(subcategory.categoryId);
          const subcategoryWithCategory = {
            ...subcategory,
            category: category || { id: "", name: "Unknown Category", description: null }
          };
          recentActivities.push({
            ...movement,
            subcategory: subcategoryWithCategory
          });
        }
      }
    }
    return {
      totalItems,
      totalCategories,
      lowStockItems,
      totalValue,
      recentActivities
    };
  }
};
var storage = new MemStorage();

// shared/schema.ts
import { pgTable, text, varchar, integer, decimal, timestamp, boolean } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod";
import { sql } from "drizzle-orm";
var users = pgTable("users", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  email: varchar("email").unique().notNull(),
  password: varchar("password").notNull(),
  // Will be hashed
  firstName: varchar("first_name"),
  lastName: varchar("last_name"),
  isActive: boolean("is_active").default(true),
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow()
});
var sessions = pgTable("sessions", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  userId: varchar("user_id").references(() => users.id),
  token: varchar("token").notNull().unique(),
  expiresAt: timestamp("expires_at").notNull(),
  createdAt: timestamp("created_at").defaultNow()
});
var categories = pgTable("categories", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  name: text("name").notNull().unique(),
  // e.g., "Cables", "Switches", "Transformers"
  userId: varchar("user_id").references(() => users.id),
  // Categories belong to users
  createdAt: timestamp("created_at").defaultNow()
});
var subcategories = pgTable("subcategories", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  categoryId: varchar("category_id").references(() => categories.id),
  name: text("name").notNull(),
  // Custom names like "11kV Indoor Cable", "Heavy Duty Switch"
  quantity: integer("quantity").notNull().default(0),
  minThreshold: integer("min_threshold").notNull().default(10),
  // Alert when below 10
  price: decimal("price", { precision: 10, scale: 2 }),
  lastUpdated: timestamp("last_updated").defaultNow()
});
var stockMovements = pgTable("stock_movements", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  subcategoryId: varchar("subcategory_id").references(() => subcategories.id),
  movementType: text("movement_type").notNull(),
  // "ADD" or "SUBTRACT"
  quantity: integer("quantity").notNull(),
  reason: text("reason"),
  createdAt: timestamp("created_at").defaultNow()
});
var signupSchema = z.object({
  email: z.string().email("Please enter a valid email"),
  password: z.string().min(6, "Password must be at least 6 characters"),
  firstName: z.string().min(1, "First name is required"),
  lastName: z.string().min(1, "Last name is required")
});
var loginSchema = z.object({
  email: z.string().email("Please enter a valid email"),
  password: z.string().min(1, "Password is required")
});
var insertCategorySchema = createInsertSchema(categories).omit({
  id: true,
  userId: true,
  createdAt: true
});
var insertSubcategorySchema = createInsertSchema(subcategories).omit({
  id: true,
  lastUpdated: true
});
var insertStockMovementSchema = createInsertSchema(stockMovements).omit({
  id: true,
  createdAt: true
});
var stockAdjustmentSchema = z.object({
  subcategoryId: z.string(),
  quantity: z.number().min(1),
  movementType: z.enum(["ADD", "SUBTRACT"]),
  reason: z.string().optional()
});

// server/routes.ts
async function registerRoutes(app2) {
  app2.get("/api/categories", async (req, res) => {
    try {
      const categories2 = await storage.getCategories();
      res.json(categories2);
    } catch (error) {
      res.status(500).json({ message: "Failed to fetch categories" });
    }
  });
  app2.get("/api/categories/with-subcategories", async (req, res) => {
    try {
      const categories2 = await storage.getCategoriesWithSubcategories();
      res.json(categories2);
    } catch (error) {
      res.status(500).json({ message: "Failed to fetch categories with subcategories" });
    }
  });
  app2.post("/api/categories", async (req, res) => {
    try {
      const data = insertCategorySchema.parse(req.body);
      const category = await storage.createCategory(data);
      res.status(201).json(category);
    } catch (error) {
      res.status(400).json({ message: "Invalid category data" });
    }
  });
  app2.put("/api/categories/:id", async (req, res) => {
    try {
      const data = insertCategorySchema.partial().parse(req.body);
      const category = await storage.updateCategory(req.params.id, data);
      if (!category) {
        return res.status(404).json({ message: "Category not found" });
      }
      res.json(category);
    } catch (error) {
      res.status(400).json({ message: "Invalid category data" });
    }
  });
  app2.delete("/api/categories/:id", async (req, res) => {
    try {
      const success = await storage.deleteCategory(req.params.id);
      if (!success) {
        return res.status(404).json({ message: "Category not found" });
      }
      res.status(204).send();
    } catch (error) {
      res.status(500).json({ message: "Failed to delete category" });
    }
  });
  app2.get("/api/subcategories", async (req, res) => {
    try {
      const categoryId = req.query.categoryId;
      const subcategories2 = await storage.getSubcategories(categoryId);
      res.json(subcategories2);
    } catch (error) {
      res.status(500).json({ message: "Failed to fetch subcategories" });
    }
  });
  app2.get("/api/subcategories/:categoryId", async (req, res) => {
    try {
      const subcategories2 = await storage.getSubcategories(req.params.categoryId);
      res.json(subcategories2);
    } catch (error) {
      res.status(500).json({ message: "Failed to fetch subcategories" });
    }
  });
  app2.get("/api/subcategories/:id", async (req, res) => {
    try {
      const subcategory = await storage.getSubcategory(req.params.id);
      if (!subcategory) {
        return res.status(404).json({ message: "Subcategory not found" });
      }
      res.json(subcategory);
    } catch (error) {
      res.status(500).json({ message: "Failed to fetch subcategory" });
    }
  });
  app2.post("/api/subcategories", async (req, res) => {
    try {
      const data = insertSubcategorySchema.parse(req.body);
      const subcategory = await storage.createSubcategory(data);
      res.status(201).json(subcategory);
    } catch (error) {
      res.status(400).json({ message: "Invalid subcategory data" });
    }
  });
  app2.put("/api/subcategories/:id", async (req, res) => {
    try {
      const data = insertSubcategorySchema.partial().parse(req.body);
      const subcategory = await storage.updateSubcategory(req.params.id, data);
      if (!subcategory) {
        return res.status(404).json({ message: "Subcategory not found" });
      }
      res.json(subcategory);
    } catch (error) {
      res.status(400).json({ message: "Invalid subcategory data" });
    }
  });
  app2.delete("/api/subcategories/:id", async (req, res) => {
    try {
      const success = await storage.deleteSubcategory(req.params.id);
      if (!success) {
        return res.status(404).json({ message: "Subcategory not found" });
      }
      res.status(204).send();
    } catch (error) {
      res.status(500).json({ message: "Failed to delete subcategory" });
    }
  });
  app2.post("/api/subcategories/adjust-stock", async (req, res) => {
    try {
      const data = stockAdjustmentSchema.parse(req.body);
      const result = await storage.adjustStock(data);
      if (!result.success) {
        return res.status(404).json({ message: "Subcategory not found" });
      }
      res.json(result);
    } catch (error) {
      res.status(400).json({ message: "Invalid stock adjustment data" });
    }
  });
  app2.get("/api/stock-movements", async (req, res) => {
    try {
      const subcategoryId = req.query.subcategoryId;
      const movements = await storage.getStockMovements(subcategoryId);
      res.json(movements);
    } catch (error) {
      res.status(500).json({ message: "Failed to fetch stock movements" });
    }
  });
  app2.get("/api/dashboard/stats", async (req, res) => {
    try {
      const stats = await storage.getDashboardStats();
      res.json(stats);
    } catch (error) {
      res.status(500).json({ message: "Failed to fetch dashboard stats" });
    }
  });
  app2.get("/api/reports/inventory-csv", async (req, res) => {
    try {
      const subcategories2 = await storage.getSubcategories();
      const csvHeader = "Category,Item Name,Quantity,Min Threshold,Price,Status\n";
      const csvRows = subcategories2.map((item) => {
        const status = item.quantity === 0 ? "Out of Stock" : item.isLowStock ? "Low Stock" : "In Stock";
        return `"${item.category.name}","${item.name}",${item.quantity},${item.minThreshold},${item.price || 0},"${status}"`;
      }).join("\n");
      const csv = csvHeader + csvRows;
      res.setHeader("Content-Type", "text/csv");
      res.setHeader("Content-Disposition", 'attachment; filename="inventory-report.csv"');
      res.send(csv);
    } catch (error) {
      res.status(500).json({ message: "Failed to generate CSV report" });
    }
  });
  const httpServer = createServer(app2);
  return httpServer;
}

// server/vite.ts
import express from "express";
import fs from "fs";
import path2 from "path";
import { createServer as createViteServer, createLogger } from "vite";

// vite.config.ts
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import path from "path";
import runtimeErrorOverlay from "@replit/vite-plugin-runtime-error-modal";
var vite_config_default = defineConfig({
  plugins: [
    react(),
    runtimeErrorOverlay(),
    ...process.env.NODE_ENV !== "production" && process.env.REPL_ID !== void 0 ? [
      await import("@replit/vite-plugin-cartographer").then(
        (m) => m.cartographer()
      )
    ] : []
  ],
  resolve: {
    alias: {
      "@": path.resolve(import.meta.dirname, "client", "src"),
      "@shared": path.resolve(import.meta.dirname, "shared"),
      "@assets": path.resolve(import.meta.dirname, "attached_assets")
    }
  },
  root: path.resolve(import.meta.dirname, "client"),
  build: {
    outDir: path.resolve(import.meta.dirname, "dist/public"),
    emptyOutDir: true
  },
  server: {
    fs: {
      strict: true,
      deny: ["**/.*"]
    }
  }
});

// server/vite.ts
import { nanoid } from "nanoid";
var viteLogger = createLogger();
function log(message, source = "express") {
  const formattedTime = (/* @__PURE__ */ new Date()).toLocaleTimeString("en-US", {
    hour: "numeric",
    minute: "2-digit",
    second: "2-digit",
    hour12: true
  });
  console.log(`${formattedTime} [${source}] ${message}`);
}
async function setupVite(app2, server) {
  const serverOptions = {
    middlewareMode: true,
    hmr: { server },
    allowedHosts: true
  };
  const vite = await createViteServer({
    ...vite_config_default,
    configFile: false,
    customLogger: {
      ...viteLogger,
      error: (msg, options) => {
        viteLogger.error(msg, options);
        process.exit(1);
      }
    },
    server: serverOptions,
    appType: "custom"
  });
  app2.use(vite.middlewares);
  app2.use("*", async (req, res, next) => {
    const url = req.originalUrl;
    try {
      const clientTemplate = path2.resolve(
        import.meta.dirname,
        "..",
        "client",
        "index.html"
      );
      let template = await fs.promises.readFile(clientTemplate, "utf-8");
      template = template.replace(
        `src="/src/main.tsx"`,
        `src="/src/main.tsx?v=${nanoid()}"`
      );
      const page = await vite.transformIndexHtml(url, template);
      res.status(200).set({ "Content-Type": "text/html" }).end(page);
    } catch (e) {
      vite.ssrFixStacktrace(e);
      next(e);
    }
  });
}
function serveStatic(app2) {
  const distPath = path2.resolve(import.meta.dirname, "public");
  if (!fs.existsSync(distPath)) {
    throw new Error(
      `Could not find the build directory: ${distPath}, make sure to build the client first`
    );
  }
  app2.use(express.static(distPath));
  app2.use("*", (_req, res) => {
    res.sendFile(path2.resolve(distPath, "index.html"));
  });
}

// server/index.ts
var app = express2();
app.use(express2.json());
app.use(express2.urlencoded({ extended: false }));
app.use((req, res, next) => {
  const start = Date.now();
  const path3 = req.path;
  let capturedJsonResponse = void 0;
  const originalResJson = res.json;
  res.json = function(bodyJson, ...args) {
    capturedJsonResponse = bodyJson;
    return originalResJson.apply(res, [bodyJson, ...args]);
  };
  res.on("finish", () => {
    const duration = Date.now() - start;
    if (path3.startsWith("/api")) {
      let logLine = `${req.method} ${path3} ${res.statusCode} in ${duration}ms`;
      if (capturedJsonResponse) {
        logLine += ` :: ${JSON.stringify(capturedJsonResponse)}`;
      }
      if (logLine.length > 80) {
        logLine = logLine.slice(0, 79) + "\u2026";
      }
      log(logLine);
    }
  });
  next();
});
(async () => {
  const server = await registerRoutes(app);
  app.use((err, _req, res, _next) => {
    const status = err.status || err.statusCode || 500;
    const message = err.message || "Internal Server Error";
    res.status(status).json({ message });
    throw err;
  });
  if (app.get("env") === "development") {
    await setupVite(app, server);
  } else {
    serveStatic(app);
  }
  const port = parseInt(process.env.PORT || "5000", 10);
  server.listen({
    port,
    host: "0.0.0.0",
    reusePort: true
  }, () => {
    log(`serving on port ${port}`);
  });
})();
