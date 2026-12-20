package dev.tsk.genericauth.adapt.audit;

import dev.tsk.auth.audit.archive.AuditArchiveSink;
import dev.tsk.genericauth.adapt.support.AdaptCalls;
import dev.tsk.genericauth.adapt.support.AdaptCounted;
import org.springframework.stereotype.Component;

import java.io.IOException;
import java.io.UncheckedIOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;

/**
 * Where the application keeps finished audit archives (already encrypted and signed by the library) when audit
 * retention is on: here, in memory, standing in for Azure Blob, GCS or an SFTP server. The library's retention job
 * uses this bean in place of its directory and S3 sinks.
 */
@Component
public class AdaptAuditArchiveSink implements AuditArchiveSink, AdaptCounted {

    private final Map<String, byte[]> archives = new ConcurrentHashMap<>();
    private final AdaptCalls calls = new AdaptCalls();

    @Override
    public AdaptCalls calls() {
        return calls;
    }

    @Override
    public String kind() {
        return "adapt-memory";
    }

    @Override
    public String store(Path file, String name) {
        calls.hit("store");
        try {
            archives.put(name, Files.readAllBytes(file));
        } catch (IOException e) {
            throw new UncheckedIOException("Could not read the archive " + file, e);
        }
        return "memory:" + name;
    }

    @Override
    public boolean exists(String name, long size) {
        calls.hit("exists");
        byte[] stored = archives.get(name);
        return stored != null && stored.length == size;
    }
}
