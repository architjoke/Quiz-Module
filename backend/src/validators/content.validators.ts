import { z } from "zod";
import { paginationQuerySchema } from "./common.validators.js";

export { topicIdParamsSchema } from "./catalog.validators.js";

export const contentListQuerySchema = paginationQuerySchema;
export type ContentListQuery = z.infer<typeof contentListQuerySchema>;
