# Installation and test history

1. The initial proof could be assembled, but no emulator was installed. `run-dosbox.sh` reported exit 77. Execution was correctly unverified at that stage.
2. After the user authorized installation of official free DOSBox in the development environment, `apt-get install -y --no-install-recommends dosbox` returned exit 100. The process could not read one apt configuration fragment or acquire `/var/lib/dpkg/lock-frontend`; it did not have a working root/system-package installation path. No system package installation succeeded.
3. Official Debian HTTPS downloads were available. DOSBox and its three missing runtime libraries were extracted into the proof directory, without modifying system files. The actual emulator then reported DOSBox version 0.74-3.
4. An early launch failed because the transitive `libmikmod.so.3` dependency was missing. The official Debian `libmikmod3` package supplied it. Subsequent dependency resolution had no missing libraries.
5. The first real batch created all 95 correct result files but remained at the DOS prompt because the batch replaced the startup command stream. The host test timed out after 90 seconds. The test batch was corrected to include its own `exit` command.
6. The output assertions were corrected for observed DOSBox behavior: AH=01h character echo goes to the console rather than redirected output; the false `if errorlevel` command may create an empty error log during redirection setup. The test now checks the exact redirected output and that the error log is empty.
7. The final original and edited-source runs both exited normally with status zero and passed all 95 complete-output comparisons. The final results and their actual DOS-created output files are included in this archive.

An optional attempt to obtain extra Debian signature metadata did not complete; a GPG verifier was not installed. No signature-verification claim is made. Official HTTPS sources and exact downloaded package hashes are recorded.
