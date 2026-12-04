import { tool } from "ai";
import {
  getAllCategoriesInput,
  getProductDetailsInput,
  returnOrderInput,
  searchProductsInput,
} from "@/lib/shop/schemas";
import {
  getAllCategoriesStep,
  getProductDetailsStep,
  returnOrderStep,
  searchProductsStep,
} from "@/lib/workflows/steps/shop-steps";

/**
 * Tools for the shopping agent. Each `execute` is a durable workflow step
 * (see lib/workflows/steps/shop-steps.ts). Admin tools live in a separate file
 * so shopping code can never reach back-office data.
 */
export const shopTools = {
  searchProducts: tool({
    description:
      "Search the product catalog by text and/or category, or browse everything when no filter is given. Returns product cards for the chat, with prices and links. An empty result is normal: say so.",
    inputSchema: searchProductsInput,
    execute: searchProductsStep,
  }),
  getAllCategories: tool({
    description:
      "Get the store's current product categories (slug, name, product count). Use it to answer 'what do you sell?' and to find valid category slugs for searchProducts.",
    inputSchema: getAllCategoriesInput,
    execute: getAllCategoriesStep,
  }),
  getProductDetails: tool({
    description:
      "Get full details for ONE product the shopper asked about: description, price, images, tags and live stock. Renders a large details card, so do NOT use it to browse, search or list products (use searchProducts). Accepts a product id or slug from a search result.",
    inputSchema: getProductDetailsInput,
    execute: getProductDetailsStep,
  }),
  returnOrder: tool({
    description:
      "File a return for an order. Needs the order number and the reason. Does NOT mean the refund is approved.",
    inputSchema: returnOrderInput,
    execute: returnOrderStep,
  }),
};
