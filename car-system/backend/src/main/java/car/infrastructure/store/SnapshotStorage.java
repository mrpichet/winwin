package car.infrastructure.store;

/** Durable storage boundary for the current application snapshot. */
public interface SnapshotStorage {
    java.util.Optional<SnapshotFile.Loaded> read();
    void write(Snapshot snapshot);
    String backup(String reason);
}
