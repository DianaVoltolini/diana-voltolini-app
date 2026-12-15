import type {StudentMaterial} from "@/lib/commerce-v2/student-delivery";
import {materialFormat,type MaterialEntry} from "@/lib/customer/material-library";

// The server-side StudentMaterial is already validated by getStudentMaterialsForOrder.
// Use the authenticated API route for all actions; no storage paths reach the client.
export function studentMaterialEntry(item:StudentMaterial,href:string):MaterialEntry {
  const available=item.isReleased;
  return {
    id:item.id,title:item.title,category:item.category,format:materialFormat(item.mime),
    available,releaseDate:item.releaseDate,publicationDate:item.publicationDate,updatedAt:item.updatedAt,
    ...(available?{
      downloadHref:href,
      ...(item.mime==="application/pdf"?{previewHref:href+"&mode=view"}:{}),
      ...(item.hasCover?{coverHref:href+"&mode=cover"}:{}),
    }:{}),
  };
}
