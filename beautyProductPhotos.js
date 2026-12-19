const PHOTO_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const MAX_BYTES = 2 * 1024 * 1024;

export function beautyPhotoPath(id) {
  return `/api/beauty/photos/${String(id).toLowerCase()}`;
}

export function detectBeautyPhotoType(buffer) {
  if (!Buffer.isBuffer(buffer) || buffer.length < 12 || buffer.length > MAX_BYTES) return null;
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) return 'image/jpeg';
  if (buffer[0] === 0x89 && buffer[1] === 0x50 && buffer[2] === 0x4e && buffer[3] === 0x47) return 'image/png';
  if (buffer.slice(0, 4).toString('ascii') === 'RIFF' && buffer.slice(8, 12).toString('ascii') === 'WEBP') return 'image/webp';
  return null;
}

export function createBeautyPhotoStore(query) {
  return {
    async save({ id, sellerId, contentType, bytes, actorId }) {
      if (!PHOTO_ID.test(id) || !sellerId || !contentType || !Buffer.isBuffer(bytes) || !actorId) {
        throw new Error('invalid_product_photo');
      }
      await query(
        `INSERT INTO beauty_product_photos (id, seller_id, content_type, bytes, created_by)
         VALUES ($1::uuid, $2, $3, $4, $5::uuid)`,
        [id, sellerId, contentType, bytes, actorId],
      );
      return { id, imageUrl: beautyPhotoPath(id), contentType };
    },
    async read(id) {
      if (!PHOTO_ID.test(id)) return null;
      const result = await query(
        'SELECT id, seller_id, content_type, bytes FROM beauty_product_photos WHERE id = $1::uuid LIMIT 1',
        [id],
      );
      return result.rows?.[0] || null;
    },
  };
}
