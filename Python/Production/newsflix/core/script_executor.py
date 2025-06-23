"""Script execution management module."""
import os
import subprocess
import time
import logging
from typing import List, Optional
from ..utils.metrics import MetricsManager, MetricsContext, track_time

logger = logging.getLogger(__name__)

class ScriptExecutor:
    """Manages the execution of a sequence of scripts with retry logic and metrics."""

    def __init__(self, env_python: str, scripts: List[str], retry_config: dict):
        """Initialize the script executor.
        
        Args:
            env_python: Path to Python interpreter in virtual environment
            scripts: List of scripts to execute
            retry_config: Configuration for retry behavior
        """
        self.env_python = env_python
        self.scripts = scripts
        self.max_retries = retry_config.get('max_retries', 3)
        self.retry_delay = retry_config.get('retry_delay', 10)
        self.cycle_delay = retry_config.get('cycle_delay', 7200)  # 2 hours

        # Initialize metrics
        self.setup_metrics()

    def setup_metrics(self) -> None:
        """Set up script execution metrics."""
        MetricsManager.SCRIPT_EXECUTIONS = Counter(
            'newsflix_script_executions_total',
            'Total number of script executions',
            ['script', 'status']
        )
        
        MetricsManager.SCRIPT_DURATION = Histogram(
            'newsflix_script_duration_seconds',
            'Duration of script executions',
            ['script'],
            buckets=(10, 30, 60, 120, 300, 600, 1800, 3600)
        )

    @track_time('script_validation')
    def validate_script_path(self, script: str) -> bool:
        """Validate that a script exists.
        
        Args:
            script: Path to the script
            
        Returns:
            bool: True if script exists, False otherwise
        """
        if not os.path.exists(script):
            logger.error(f"Script not found: {script}")
            MetricsManager.SCRIPT_EXECUTIONS.labels(
                script=script, 
                status='validation_failed'
            ).inc()
            return False
        return True

    @track_time('script_execution')
    def execute_script(self, script: str) -> bool:
        """Execute a single script with retry logic.
        
        Args:
            script: Path to the script to execute
            
        Returns:
            bool: True if execution succeeded, False otherwise
        """
        if not self.validate_script_path(script):
            return False

        for attempt in range(1, self.max_retries + 1):
            try:
                with MetricsContext(f'execute_{os.path.basename(script)}'):
                    logger.info(f"Executing {script} (Attempt {attempt})...")
                    start_time = time.time()
                    
                    subprocess.run([self.env_python, script], check=True)
                    
                    duration = time.time() - start_time
                    MetricsManager.SCRIPT_DURATION.labels(
                        script=os.path.basename(script)
                    ).observe(duration)
                    
                    MetricsManager.SCRIPT_EXECUTIONS.labels(
                        script=os.path.basename(script),
                        status='success'
                    ).inc()
                    
                    logger.info(f"{script} executed successfully in {duration:.2f} seconds")
                    return True

            except subprocess.CalledProcessError as e:
                logger.error(f"Error executing {script}: {e}")
                MetricsManager.SCRIPT_EXECUTIONS.labels(
                    script=os.path.basename(script),
                    status='error'
                ).inc()
                
                if attempt < self.max_retries:
                    logger.info(f"Retrying in {self.retry_delay} seconds...")
                    time.sleep(self.retry_delay)

        logger.error(f"Failed to execute {script} after {self.max_retries} attempts")
        return False

    def run_cycle(self) -> bool:
        """Run one complete cycle of all scripts.
        
        Returns:
            bool: True if all scripts executed successfully, False otherwise
        """
        with MetricsContext('script_cycle'):
            for script in self.scripts:
                if not self.execute_script(script):
                    logger.warning(f"Skipping remaining scripts due to failure in {script}")
                    return False
            return True

    def start(self) -> None:
        """Start the continuous execution loop."""
        logger.info("Starting script execution loop")
        
        while True:
            try:
                success = self.run_cycle()
                if success:
                    logger.info(f"Sleeping for {self.cycle_delay}s before next cycle")
                    time.sleep(self.cycle_delay)
                else:
                    logger.error("Cycle failed, retrying immediately")
                    
            except KeyboardInterrupt:
                logger.info("Script execution interrupted by user")
                break
            except Exception as e:
                logger.error(f"Unexpected error in execution cycle: {e}", exc_info=True)
                time.sleep(self.cycle_delay)  # Sleep before retry on unexpected errors
