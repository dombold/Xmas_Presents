// Finds preview pictures for wishlist ideas that have a link but no picture yet
// (ideas added before pictures existed, or whose shop didn't answer at the time).
// Safe to re-run.
//   npm run wish:pictures
import "dotenv/config";
import { prisma } from "../lib/prisma";
import { fetchPreviewImage } from "../lib/linkPreview";

async function main() {
  const items = await prisma.wishlistItem.findMany({
    where: { url: { not: null }, imageUrl: null },
    select: { id: true, url: true },
  });
  let found = 0;
  for (const item of items) {
    const imageUrl = await fetchPreviewImage(item.url!);
    if (imageUrl) {
      await prisma.wishlistItem.update({ where: { id: item.id }, data: { imageUrl } });
      found++;
    }
  }
  console.log(`Checked ${items.length} linked idea(s); found ${found} picture(s).`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
