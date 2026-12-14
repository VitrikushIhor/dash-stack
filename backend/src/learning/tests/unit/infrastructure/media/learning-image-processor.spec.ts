import sharp from 'sharp';
import { BadRequestException } from '../../../../../common/exceptions/domain.exception';
import { LEARNING_ERRORS } from '../../../../domain/constant/learning-errors';
import { SharpLearningImageProcessor } from '../../../../infrastructure/media/sharp-learning-image-processor';

describe('SharpLearningImageProcessor', () => {
  const processor = new SharpLearningImageProcessor();

  it('should_accept_a_supported_image_and_return_normalized_metadata', async () => {
    const source = await sharp({
      create: { width: 12, height: 8, channels: 3, background: '#ff0000' },
    })
      .png()
      .toBuffer();

    const image = await processor.process(source);

    expect(image).toMatchObject({ mimeType: 'image/png', width: 12, height: 8 });
    expect(image.bytes.length).toBeGreaterThan(0);
    await expect(sharp(image.bytes).metadata()).resolves.toMatchObject({
      format: 'png',
      width: 12,
      height: 8,
    });
  });

  it('should_normalize_exif_orientation_before_reporting_dimensions', async () => {
    const source = await sharp({
      create: { width: 12, height: 8, channels: 3, background: '#00ff00' },
    })
      .jpeg()
      .withMetadata({ orientation: 6 })
      .toBuffer();

    const image = await processor.process(source);

    expect(image).toMatchObject({ mimeType: 'image/jpeg', width: 8, height: 12 });
    await expect(sharp(image.bytes).metadata()).resolves.toMatchObject({
      format: 'jpeg',
      width: 8,
      height: 12,
    });
    await expect(sharp(image.bytes).metadata()).resolves.not.toHaveProperty('orientation');
  });

  it.each([
    ['invalid_bytes', Buffer.from('not an image')],
    ['svg_is_not_allowed', Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"/>')],
  ])('should_reject_%s', async (_reason, bytes) => {
    await expect(processor.process(bytes)).rejects.toThrow(BadRequestException);
    await expect(processor.process(bytes)).rejects.toThrow(LEARNING_ERRORS.INVALID_LEARNING_MEDIA);
  });

  it('should_reject_an_image_side_above_4096_pixels', async () => {
    const source = await sharp({
      create: { width: 4_097, height: 1, channels: 3, background: '#0000ff' },
    })
      .png()
      .toBuffer();

    await expect(processor.process(source)).rejects.toThrow(LEARNING_ERRORS.INVALID_LEARNING_MEDIA);
  });

  it('should_reject_an_image_above_the_decoded_pixel_budget', async () => {
    const source = await sharp({
      create: { width: 4_096, height: 4_096, channels: 3, background: '#000000' },
    })
      .png()
      .toBuffer();

    await expect(processor.process(source)).rejects.toThrow(LEARNING_ERRORS.INVALID_LEARNING_MEDIA);
  });

  it('should_reject_a_multiframe_animated_webp', async () => {
    const animatedWebp = Buffer.from(
      'UklGRmgBAABXRUJQVlA4WAoAAAACAAAABwAABwAAQU5JTQYAAAD/////AABBTk1GpAAAAAAAAAAAAAcAAAcAAPQBAAJWUDggjAAAAHACAJ0BKggACAABQCYlsAJ0MpJ6WYG9/CAoYfQA/vTFnSKef/w17moXxs1xdz0uwIP/pz3lXz4PmNzYl8MbBH3ipywnT3swBsX8PBfmNXJTNR8Vhvbr/iBNVSj/72b/zhpKl8Kfyv+VFct//8fOf+hv/SXQi9/xO/OxOdDgE/tiOeyIg/4v47eL5WAAQU5NRpAAAAAAAAACAAAHAAADAAD0AQAAVlA4IHgAAAA0AgCdASoIAAQAAAAmJbACdDXAPJgBXJsZqAD0d/XnL/f//VznT+mUloz4yAv/gtJSfrH4qjIiMwcH/nRidun7/Tmn/P/W4jlY6//JyHr//8I6vyd0N8YH//Huz+2Izbrf+5/sH//cKHv/9TkMy//2MC/iL//BAAA=',
      'base64',
    );

    await expect(sharp(animatedWebp).metadata()).resolves.toMatchObject({ pages: 2 });
    await expect(processor.process(animatedWebp)).rejects.toThrow(
      LEARNING_ERRORS.INVALID_LEARNING_MEDIA,
    );
  });

  it('should_reject_input_above_the_compressed_byte_limit_before_decoding', async () => {
    await expect(processor.process(Buffer.alloc(5_242_881))).rejects.toThrow(
      LEARNING_ERRORS.INVALID_LEARNING_MEDIA,
    );
  });
});
