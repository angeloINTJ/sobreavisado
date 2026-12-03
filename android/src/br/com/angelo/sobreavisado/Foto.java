package br.com.angelo.sobreavisado;

import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.graphics.BitmapShader;
import android.graphics.Canvas;
import android.graphics.Matrix;
import android.graphics.Paint;
import android.graphics.Shader;

/**
 * Foto.java: a foto de uma pessoa, recortada em círculo no tamanho do avatar.
 *
 * A foto da escala é um JPEG (ou PNG ou WebP) de até 256 por 256 em data: URL; os bytes
 * já vêm decodificados de base64 por Escala.fotoEmBytes. Aqui ela vira um Bitmap
 * quadrado do tamanho do avatar em pixels (o chamador converte dp em px pela densidade
 * da tela), com o centro da foto cortado em círculo por um BitmapShader e o resto
 * transparente: o círculo de fundo do avatar (avatar_fundo.xml) aparece por trás.
 *
 * A decodificação já reduz a imagem pela metade quantas vezes couber, para uma foto de
 * 256 não ocupar mais memória do que o avatar de 24dp precisa. Foto que não decodifica
 * devolve null, e o avatar mostra as iniciais.
 */
final class Foto {

    private Foto() {
    }

    /**
     * @param bytes a imagem (jpeg, png ou webp)
     * @param tamanhoPx o lado do avatar, em pixels
     * @return o Bitmap do círculo, ou null se a imagem não pôde ser lida
     */
    static Bitmap circular(byte[] bytes, int tamanhoPx) {
        if (bytes == null || tamanhoPx <= 0) {
            return null;
        }
        BitmapFactory.Options medidas = new BitmapFactory.Options();
        medidas.inJustDecodeBounds = true;
        BitmapFactory.decodeByteArray(bytes, 0, bytes.length, medidas);
        if (medidas.outWidth <= 0 || medidas.outHeight <= 0) {
            return null;
        }
        BitmapFactory.Options opcoes = new BitmapFactory.Options();
        opcoes.inSampleSize = Math.max(1, Math.min(medidas.outWidth, medidas.outHeight) / tamanhoPx);
        Bitmap origem = BitmapFactory.decodeByteArray(bytes, 0, bytes.length, opcoes);
        if (origem == null) {
            return null;
        }

        Bitmap saida = Bitmap.createBitmap(tamanhoPx, tamanhoPx, Bitmap.Config.ARGB_8888);
        // A foto cobre o quadrado inteiro (a escala é a maior das duas) e fica centrada.
        float escala = Math.max((float) tamanhoPx / origem.getWidth(), (float) tamanhoPx / origem.getHeight());
        Matrix matriz = new Matrix();
        matriz.setScale(escala, escala);
        matriz.postTranslate((tamanhoPx - origem.getWidth() * escala) / 2f, (tamanhoPx - origem.getHeight() * escala) / 2f);
        BitmapShader sombreador = new BitmapShader(origem, Shader.TileMode.CLAMP, Shader.TileMode.CLAMP);
        sombreador.setLocalMatrix(matriz);
        Paint tinta = new Paint(Paint.ANTI_ALIAS_FLAG | Paint.FILTER_BITMAP_FLAG);
        tinta.setShader(sombreador);
        new Canvas(saida).drawCircle(tamanhoPx / 2f, tamanhoPx / 2f, tamanhoPx / 2f, tinta);
        origem.recycle();
        return saida;
    }
}
