import type {
  IDataObject,
  IExecuteFunctions,
  INodeExecutionData,
  INodeType,
  INodeTypeDescription,
} from "n8n-workflow";
import { NodeConnectionTypes } from "n8n-workflow";

export class AutoVerse implements INodeType {
  description: INodeTypeDescription = {
    displayName: "AutoVerse",
    name: "autoVerse",
    icon: "fa:shopping-cart",
    group: ["transform"],
    version: 1,
    subtitle: '={{$parameter["operation"] + ": " + $parameter["resource"]}}',
    description: "Interact with AutoVerse Smart Store backend API",
    defaults: { name: "AutoVerse" },
    inputs: [NodeConnectionTypes.Main],
    outputs: [NodeConnectionTypes.Main],
    credentials: [{ name: "autoVerseApi", required: true }],
    properties: [
      {
        displayName: "Resource",
        name: "resource",
        type: "options",
        options: [
          { name: "Product", value: "product" },
          { name: "Order", value: "order" },
          { name: "Inventory", value: "inventory" },
          { name: "Sales", value: "sales" },
        ],
        default: "product",
      },
      {
        displayName: "Operation",
        name: "operation",
        type: "options",
        displayOptions: { show: { resource: ["product"] } },
        options: [
          { name: "List", value: "list" },
          { name: "Get", value: "get" },
          { name: "Create", value: "create" },
          { name: "Update", value: "update" },
        ],
        default: "list",
      },
      {
        displayName: "Operation",
        name: "operation",
        type: "options",
        displayOptions: { show: { resource: ["order"] } },
        options: [
          { name: "List", value: "list" },
          { name: "Get", value: "get" },
          { name: "Update Status", value: "update" },
        ],
        default: "list",
      },
      {
        displayName: "Operation",
        name: "operation",
        type: "options",
        displayOptions: { show: { resource: ["inventory"] } },
        options: [
          { name: "List", value: "list" },
          { name: "Update Stock", value: "update" },
        ],
        default: "list",
      },
      {
        displayName: "Operation",
        name: "operation",
        type: "options",
        displayOptions: { show: { resource: ["sales"] } },
        options: [{ name: "Summary", value: "summary" }],
        default: "summary",
      },
      {
        displayName: "Product ID",
        name: "productId",
        type: "string",
        default: "",
        displayOptions: { show: { resource: ["product"], operation: ["get", "update"] } },
      },
      {
        displayName: "Name",
        name: "productName",
        type: "string",
        default: "",
        displayOptions: { show: { resource: ["product"], operation: ["create", "update"] } },
      },
      {
        displayName: "Price (cents)",
        name: "priceCents",
        type: "number",
        default: 0,
        displayOptions: { show: { resource: ["product"], operation: ["create", "update"] } },
      },
      {
        displayName: "Order Number",
        name: "orderNumber",
        type: "string",
        default: "",
        displayOptions: { show: { resource: ["order"], operation: ["get", "update"] } },
      },
      {
        displayName: "Status",
        name: "status",
        type: "string",
        default: "",
        displayOptions: { show: { resource: ["order"], operation: ["list", "update"] } },
      },
      {
        displayName: "Variant ID",
        name: "variantId",
        type: "string",
        default: "",
        displayOptions: { show: { resource: ["inventory"], operation: ["update"] } },
      },
      {
        displayName: "Stock",
        name: "stock",
        type: "number",
        default: 0,
        displayOptions: { show: { resource: ["inventory"], operation: ["update"] } },
      },
    ],
  };

  async execute(this: IExecuteFunctions): Promise<INodeExecutionData[][]> {
    const items = this.getInputData();
    const credentials = await this.getCredentials("autoVerseApi");
    const baseUrl = String(credentials.baseUrl).replace(/\/+$/, "");
    const output: INodeExecutionData[] = [];

    for (let i = 0; i < items.length; i += 1) {
      const resource = this.getNodeParameter("resource", i) as string;
      const operation = this.getNodeParameter("operation", i) as string;
      let method: "GET" | "POST" | "PATCH" = "GET";
      let url = "";
      let body: IDataObject | undefined;

      if (resource === "product" && operation === "list") url = "/api/v1/products";
      if (resource === "product" && operation === "get") {
        url = `/api/v1/products/${this.getNodeParameter("productId", i)}`;
      }
      if (resource === "product" && operation === "create") {
        method = "POST";
        url = "/api/v1/products";
        body = {
          name: this.getNodeParameter("productName", i),
          price_cents: this.getNodeParameter("priceCents", i),
        };
      }
      if (resource === "product" && operation === "update") {
        method = "PATCH";
        url = `/api/v1/products/${this.getNodeParameter("productId", i)}`;
        body = {
          name: this.getNodeParameter("productName", i),
          price_cents: this.getNodeParameter("priceCents", i),
        };
      }
      if (resource === "order" && operation === "list") {
        const status = this.getNodeParameter("status", i) as string;
        url = status ? `/api/v1/orders?status=${encodeURIComponent(status)}` : "/api/v1/orders";
      }
      if (resource === "order" && operation === "get") {
        url = `/api/v1/orders/${this.getNodeParameter("orderNumber", i)}`;
      }
      if (resource === "order" && operation === "update") {
        method = "PATCH";
        url = `/api/v1/orders/${this.getNodeParameter("orderNumber", i)}`;
        body = { status: this.getNodeParameter("status", i) };
      }
      if (resource === "inventory" && operation === "list") url = "/api/v1/inventory";
      if (resource === "inventory" && operation === "update") {
        method = "PATCH";
        url = `/api/v1/inventory/${this.getNodeParameter("variantId", i)}`;
        body = { stock: this.getNodeParameter("stock", i) };
      }
      if (resource === "sales") url = "/api/v1/summary";

      if (!url) throw new Error("Unsupported operation");

      const response = await this.helpers.request({
        method,
        uri: `${baseUrl}${url}`,
        body,
        json: true,
      });
      const data = (response as IDataObject).data ?? response;
      output.push(...this.helpers.returnJsonArray(data as IDataObject | IDataObject[]));
    }

    return [output];
  }
}
