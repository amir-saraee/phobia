package app.lanternwalk;

import android.content.ContentProvider;
import android.content.ContentValues;
import android.database.Cursor;
import android.database.MatrixCursor;
import android.net.Uri;
import android.os.ParcelFileDescriptor;
import android.provider.OpenableColumns;

import java.io.File;
import java.io.FileNotFoundException;

/** Hands the progress picture, and nothing else, to the app the player shares it with. */
public class SharedFile extends ContentProvider {
  static final String NAME = "lanternwalk-progress.png";

  private File file(Uri u) { return NAME.equals(u.getLastPathSegment()) && getContext() != null ? new File(getContext().getCacheDir(), NAME) : null; }

  @Override public boolean onCreate() { return true; }
  @Override public String getType(Uri u) { return "image/png"; }
  @Override public ParcelFileDescriptor openFile(Uri u, String mode) throws FileNotFoundException {
    File f = file(u);
    if (f == null || !"r".equals(mode)) throw new FileNotFoundException();
    return ParcelFileDescriptor.open(f, ParcelFileDescriptor.MODE_READ_ONLY);
  }
  @Override public Cursor query(Uri u, String[] want, String where, String[] args, String order) {
    File f = file(u);
    String[] cols = want != null ? want : new String[] {OpenableColumns.DISPLAY_NAME, OpenableColumns.SIZE};
    MatrixCursor c = new MatrixCursor(cols, 1);
    if (f == null) return c;
    Object[] row = new Object[cols.length];
    for (int i = 0; i < cols.length; i++) row[i] = OpenableColumns.DISPLAY_NAME.equals(cols[i]) ? NAME : OpenableColumns.SIZE.equals(cols[i]) ? (Object) f.length() : null;
    c.addRow(row);
    return c;
  }
  @Override public Uri insert(Uri u, ContentValues v) { return null; }
  @Override public int delete(Uri u, String where, String[] args) { return 0; }
  @Override public int update(Uri u, ContentValues v, String where, String[] args) { return 0; }
}
