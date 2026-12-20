package dev.tsk.genericauth.adapt.support;

/** A replacement that counts its calls, so tests can prove that it is the one in use. */
public interface AdaptCounted {

    AdaptCalls calls();
}
