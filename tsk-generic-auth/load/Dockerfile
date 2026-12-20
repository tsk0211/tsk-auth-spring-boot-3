# Apache JMeter for the TSK Generic Auth load tests. Built by docker-compose.load.yml (service "jmeter").
FROM eclipse-temurin:21-jre

ARG JMETER_VERSION=5.6.3
# SHA-512 of apache-jmeter-5.6.3.tgz, as published next to it on archive.apache.org (…/apache-jmeter-5.6.3.tgz.sha512).
# Change both lines together; the build stops if the download does not match.
ARG JMETER_SHA512=5978a1a35edb5a7d428e270564ff49d2b1b257a65e17a759d259a9283fc17093e522fe46f474a043864aea6910683486340706d745fcdf3db1505fd71e689083

ENV JMETER_HOME=/opt/jmeter \
    PATH=/opt/jmeter/bin:$PATH \
    HEAP="-Xms1g -Xmx1g -XX:MaxMetaspaceSize=256m"

RUN set -eux; \
    apt-get update; \
    apt-get install -y --no-install-recommends curl ca-certificates; \
    curl -fsSL --retry 3 -o /tmp/jmeter.tgz \
        "https://archive.apache.org/dist/jmeter/binaries/apache-jmeter-${JMETER_VERSION}.tgz"; \
    echo "${JMETER_SHA512}  /tmp/jmeter.tgz" | sha512sum -c -; \
    tar -xzf /tmp/jmeter.tgz -C /opt; \
    mv "/opt/apache-jmeter-${JMETER_VERSION}" "${JMETER_HOME}"; \
    rm -rf /tmp/jmeter.tgz "${JMETER_HOME}/docs" "${JMETER_HOME}/printable_docs"; \
    apt-get purge -y curl; apt-get autoremove -y; rm -rf /var/lib/apt/lists/*; \
    cd /tmp && jmeter --version && rm -f /tmp/jmeter.log

# The load folder (plans, data, results) is mounted here.
WORKDIR /load
ENTRYPOINT ["jmeter"]
