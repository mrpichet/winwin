package car.infrastructure.store;

/** Legacy snapshot boundary used for one-time import and recovery. */
public interface SnapshotStorage {
    java.util.Optional<SnapshotFile.Loaded> read();
    void write(Snapshot snapshot);
    String backup(String reason);
}
